import { NextResponse, type NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { detectDevice } from "@/lib/analytics/source";
import { cleanText, clientIp, createRateLimiter, getCountry, isCrossSite } from "@/lib/analytics/request";
import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE,
  CONSENT_VERSION,
  parseConsent,
  serializeConsent,
  type ConsentAction,
} from "@/lib/consent";

// Node runtime + ไม่ cache: ต้องรันทุกครั้ง
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * บันทึกความยินยอมคุกกี้ (PDPA) จากแบนเนอร์ แล้วตั้งคุกกี้ ms_consent
 * - บันทึกลงตาราง cookie_consents ผ่าน RPC public.record_cookie_consent (migration 0010) ด้วย anon key
 * - ถ้าไม่ยินยอมคุกกี้สถิติ -> ลบคุกกี้ ms_vid / ms_sid ของระบบสถิติทันที
 * - ตั้งคุกกี้ให้เสมอแม้บันทึกฐานข้อมูลไม่สำเร็จ (ผู้ชมจะได้ไม่ถูกถามซ้ำทุกหน้า) แต่ตอบ ok:false ให้รู้
 */

const ACTIONS: ConsentAction[] = ["accept_all", "reject_all", "custom"];
const limited = createRateLimiter(20, 10 * 60_000); // คนจริงไม่กดเกินนี้ใน 10 นาที

export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return NextResponse.json({ ok: false }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > 2_000) return NextResponse.json({ ok: false }, { status: 413 });
  if (limited(clientIp(req))) return NextResponse.json({ ok: false }, { status: 429 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = body?.action as ConsentAction | undefined;
  if (!body || !action || !ACTIONS.includes(action) || typeof body.analytics !== "boolean") {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const analytics = action === "accept_all" ? true : action === "reject_all" ? false : body.analytics;

  const localeRaw = cleanText(body.locale, 10);
  const locale = localeRaw && hasLocale(routing.locales, localeRaw) ? localeRaw : null;

  // ใช้ consent_id เดิมถ้ามี (เปลี่ยนใจภายหลังจะเชื่อมกับประวัติเดิมได้)
  const prev = parseConsent(req.cookies.get(CONSENT_COOKIE)?.value);
  const id = prev?.id ?? crypto.randomUUID();

  let saved = false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    try {
      const res = await fetch(`${url}/rest/v1/rpc/record_cookie_consent`, {
        method: "POST",
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          p_consent_id: id,
          p_action: action,
          p_analytics: analytics,
          p_policy_version: CONSENT_VERSION,
          p_locale: locale,
          p_country: getCountry(req),
          p_device: detectDevice(req.headers.get("user-agent") ?? ""),
        }),
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      });
      saved = res.ok;
      if (!res.ok) console.error(`[consent] rpc failed: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
    } catch (err) {
      console.error("[consent] rpc error:", (err as Error).message);
    }
  }

  const out = NextResponse.json({ ok: saved, analytics });
  out.cookies.set(CONSENT_COOKIE, serializeConsent({ version: CONSENT_VERSION, analytics, id }), {
    httpOnly: false, // แบนเนอร์ต้องอ่านได้
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: CONSENT_MAX_AGE,
  });
  if (!analytics) {
    // ลบคุกกี้ของระบบสถิติ (path เดียวกับตอนตั้งใน /api/track)
    out.cookies.set("ms_vid", "", { path: "/", maxAge: 0 });
    out.cookies.set("ms_sid", "", { path: "/", maxAge: 0 });
  }
  return out;
}
