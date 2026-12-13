import { NextResponse, type NextRequest } from "next/server";

// Node runtime + ไม่ cache: route นี้อ่านความลับฝั่ง server และต้องรันทุกครั้ง
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * แจ้งเตือน LINE ส่วนตัวของแอดมินเมื่อมีการจอง + แนบสลิปใหม่ (LINE Messaging API: push)
 *
 * - LINE_CHANNEL_ACCESS_TOKEN / LINE_ADMIN_USER_ID อ่านจาก process.env ที่นี่ที่เดียว
 *   (ไม่มี prefix NEXT_PUBLIC_ จึงไม่ถูกส่งไปฝั่ง Client และไม่อยู่ใน response)
 * - route นี้เปิดสาธารณะ (ลูกค้าไม่ได้ login) จึงกันการถูกยิงมั่ว 4 ชั้น:
 *   ตรวจรูปแบบข้อมูล, ตรวจว่ามีคิวจริงในระบบ (get_busy_slots), จำกัดอัตรา, กันส่งซ้ำรหัสเดิม
 * - ไม่ว่าจะส่ง LINE สำเร็จหรือไม่ จะตอบกลับเร็วและไม่ throw (ฝั่งลูกค้าไม่รอผลอยู่แล้ว)
 */

const LINE_PUSH_URL = "https://api.line.me/v2/bot/message/push";
const TZ = "Asia/Bangkok";

// ---------- กันยิงรัว (in-memory ต่อ instance; พอสำหรับร้านขนาดนี้) ----------
const hits = new Map<string, number[]>();
const seenCodes = new Map<string, number>();
const PER_IP_MAX = 8;          // ต่อ IP
const PER_IP_WINDOW = 10 * 60_000;
const GLOBAL_MAX = 60;         // รวมทุก IP
const GLOBAL_WINDOW = 60 * 60_000;
const DEDUPE_TTL = 24 * 60 * 60_000;

function rateLimited(ip: string, now: number): boolean {
  const mine = (hits.get(ip) ?? []).filter((t) => now - t < PER_IP_WINDOW);
  const all = (hits.get("*") ?? []).filter((t) => now - t < GLOBAL_WINDOW);
  if (mine.length >= PER_IP_MAX || all.length >= GLOBAL_MAX) {
    hits.set(ip, mine);
    hits.set("*", all);
    return true;
  }
  mine.push(now);
  all.push(now);
  hits.set(ip, mine);
  hits.set("*", all);
  if (hits.size > 2000) for (const k of hits.keys()) if (k !== "*" && !(hits.get(k)?.length)) hits.delete(k);
  return false;
}

// ---------- ตรวจและทำความสะอาดข้อมูลจาก client ----------
type Payload = {
  code: string;
  customerName: string;
  packageName: string;
  startUtc: string;
  endUtc: string;
  depositAmount: number;
  totalAmount: number;
  currency: "THB" | "USD";
  paymentMethod: string;
  contactChannel: string;
  contactValue: string;
  location: string | null;
  notes: string | null;
  slipAttached: boolean;
  locale: string;
  people: number | null;
};

const clean = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "";

function parse(raw: unknown): Payload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const code = clean(r.code, 20);
  if (!/^MS-[0-9A-F]{8}$/.test(code)) return null;
  const start = new Date(clean(r.startUtc, 40));
  const end = new Date(clean(r.endUtc, 40));
  if (Number.isNaN(+start) || Number.isNaN(+end) || end <= start) return null;
  const deposit = Number(r.depositAmount);
  const total = Number(r.totalAmount);
  if (!Number.isFinite(deposit) || !Number.isFinite(total) || deposit < 0 || total < 0 || total > 10_000_000) return null;
  const currency = r.currency === "USD" ? "USD" : r.currency === "THB" ? "THB" : null;
  if (!currency) return null;
  const customerName = clean(r.customerName, 120);
  const contactValue = clean(r.contactValue, 200);
  if (!customerName || !contactValue) return null;
  return {
    code,
    customerName,
    packageName: clean(r.packageName, 120) || "-",
    startUtc: start.toISOString(),
    endUtc: end.toISOString(),
    depositAmount: deposit,
    totalAmount: total,
    currency,
    paymentMethod: clean(r.paymentMethod, 30),
    contactChannel: clean(r.contactChannel, 30) || "-",
    contactValue,
    location: clean(r.location, 200) || null,
    notes: clean(r.notes, 300) || null,
    slipAttached: r.slipAttached === true,
    locale: clean(r.locale, 10),
    people: Number.isInteger(r.people) && (r.people as number) >= 1 && (r.people as number) <= 30 ? (r.people as number) : null,
  };
}

/** ยืนยันว่ามีคิวนี้อยู่จริงในฐานข้อมูล (ใช้ RPC สาธารณะตัวเดิมที่หน้าจองใช้ ไม่ต้องใช้ service key) */
async function bookingExists(p: Payload): Promise<boolean | "unknown"> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return "unknown";
  try {
    const res = await fetch(`${url}/rest/v1/rpc/get_busy_slots`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        range_start: new Date(+new Date(p.startUtc) - 60_000).toISOString(),
        range_end: new Date(+new Date(p.endUtc) + 60_000).toISOString(),
      }),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!res.ok) return "unknown";
    const rows = (await res.json()) as { start_time_utc: string; end_time_utc: string }[];
    return rows.some((b) => +new Date(b.start_time_utc) === +new Date(p.startUtc) && +new Date(b.end_time_utc) === +new Date(p.endUtc));
  } catch {
    return "unknown";
  }
}

// ---------- จัดข้อความ ----------
const PAY_LABEL: Record<string, string> = { promptpay: "PromptPay", paypal: "PayPal", wise: "โอนต่างประเทศ (Wise)" };
const fmtDate = (d: Date) =>
  new Intl.DateTimeFormat("th-TH", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(d);
const fmtTime = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
const fmtMoney = (n: number, c: "THB" | "USD") =>
  c === "THB" ? `฿${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `US$${n.toFixed(2)}`;

function buildMessage(p: Payload, adminUrl: string): string {
  const s = new Date(p.startUtc);
  const e = new Date(p.endUtc);
  const lines = [
    "📸 มีคิวจองใหม่ — Midnight Shutter",
    `รหัส: ${p.code}`,
    "",
    `👤 ${p.customerName}`,
    `📦 ${p.packageName}${p.people ? ` · ${p.people} คน` : ""}`,
    `🗓 ${fmtDate(s)}`,
    `⏰ ${fmtTime(s)}–${fmtTime(e)} น. (เวลาไทย)`,
    `💰 มัดจำ ${fmtMoney(p.depositAmount, p.currency)} (ทั้งหมด ${fmtMoney(p.totalAmount, p.currency)})`,
    `💳 ${PAY_LABEL[p.paymentMethod] ?? (p.paymentMethod || "-")}`,
    `📞 ${p.contactChannel}: ${p.contactValue}`,
  ];
  if (p.location) lines.push(`📍 ${p.location}`);
  if (p.notes) lines.push(`📝 ${p.notes}`);
  lines.push(
    "",
    p.slipAttached ? "✅ แนบสลิปแล้ว — รอตรวจยอด" : "⚠️ ยังไม่พบสลิป",
    "",
    `ตรวจสลิป/ยืนยันคิว: ${adminUrl}`,
  );
  return lines.join("\n").slice(0, 4900); // LINE จำกัด 5000 ตัวอักษร/ข้อความ
}

export async function POST(req: NextRequest) {
  // ตอบ 200/ok เสมอเมื่อการส่งผิดพลาดฝั่งปลายทาง เพื่อไม่ให้ใครใช้ response เดาสถานะ
  try {
    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    const to = process.env.LINE_ADMIN_USER_ID;
    if (!token || !to) {
      console.warn("[notify-line] LINE_CHANNEL_ACCESS_TOKEN / LINE_ADMIN_USER_ID not set — skipped");
      return NextResponse.json({ ok: false, skipped: "not_configured" });
    }

    if (Number(req.headers.get("content-length") ?? 0) > 8_000) {
      return NextResponse.json({ ok: false }, { status: 413 });
    }
    const payload = parse(await req.json().catch(() => null));
    if (!payload) return NextResponse.json({ ok: false }, { status: 400 });

    const now = Date.now();
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    if (rateLimited(ip, now)) return NextResponse.json({ ok: false }, { status: 429 });

    for (const [c, t] of seenCodes) if (now - t > DEDUPE_TTL) seenCodes.delete(c);
    if (seenCodes.has(payload.code)) return NextResponse.json({ ok: true, duplicate: true });

    if ((await bookingExists(payload)) === false) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    seenCodes.set(payload.code, now);

    const base = (process.env.SITE_URL || req.nextUrl.origin).replace(/\/+$/, "");
    const res = await fetch(LINE_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ to, messages: [{ type: "text", text: buildMessage(payload, `${base}/admin/dashboard`) }] }),
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });

    if (!res.ok) {
      seenCodes.delete(payload.code); // ให้ลองใหม่ได้ถ้าส่งไม่สำเร็จ
      // log เฉพาะสถานะ/ข้อความ error ของ LINE (เช่น 429 โควตาเต็ม) — ไม่ log token
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      console.error(`[notify-line] LINE push failed: ${res.status} ${detail}`);
      return NextResponse.json({ ok: false });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[notify-line] error:", (err as Error).message);
    return NextResponse.json({ ok: false });
  }
}
