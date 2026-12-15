import { NextResponse, type NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { classifySource, detectDevice, referrerHost } from "@/lib/analytics/source";
import { cleanText as clean, clientIp, createRateLimiter, getCountry, isCrossSite } from "@/lib/analytics/request";
import { CONSENT_COOKIE, parseConsent } from "@/lib/consent";

// Node runtime + ไม่ cache: ต้องรันทุกครั้งที่มีการเปิดหน้า
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * รับสถิติการเปิดหน้าจาก <AnalyticsTracker /> แล้วบันทึกผ่าน RPC public.track_page_view (migration 0009)
 *
 * - ใช้ anon key เหมือน notify-line / get_busy_slots (โปรเจกต์นี้ไม่ใช้ service_role key ฝั่งเว็บ)
 * - ประเทศอ่านจาก header ของโฮสต์ที่ฝั่ง server เท่านั้น: x-vercel-ip-country -> cf-ipcountry -> ANALYTICS_DEV_COUNTRY (dev)
 * - visitor / session ใช้คุกกี้ httpOnly ของเว็บเอง ไม่เก็บ IP
 * - PDPA: บันทึกเฉพาะผู้ชมที่ยินยอมคุกกี้สถิติแล้ว (คุกกี้ ms_consent ที่ /api/consent ตั้ง) — เช็กซ้ำฝั่ง server
 * - ตอบ 204 เสมอ (ไม่ทำให้หน้าเว็บพัง และไม่บอกสถานะภายใน)
 */

const VISITOR_COOKIE = "ms_vid";
const SESSION_COOKIE = "ms_sid";
const VISITOR_MAX_AGE = 60 * 60 * 24 * 365; // 1 ปี
const SESSION_MAX_AGE = 60 * 30; // เงียบเกิน 30 นาที = session ใหม่

const BOT_RE =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|lighthouse|headless|pingdom|uptime|vercel-screenshot/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// กันยิงรัว: ต่อ IP 120 ครั้ง / 10 นาที (คนจริงเปิดไม่ถึง)
const rateLimited = createRateLimiter(120, 10 * 60_000);

const noContent = () => new NextResponse(null, { status: 204 });

export async function POST(req: NextRequest) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return noContent();

    // กันบอต และกันเว็บอื่นยิงเข้ามา
    const ua = req.headers.get("user-agent") ?? "";
    if (!ua || BOT_RE.test(ua)) return noContent();
    if (isCrossSite(req)) return noContent();
    // ยังไม่ยินยอม / ปฏิเสธคุกกี้สถิติ -> ไม่บันทึกและไม่ตั้งคุกกี้ใด ๆ
    if (!parseConsent(req.cookies.get(CONSENT_COOKIE)?.value)?.analytics) return noContent();
    if (Number(req.headers.get("content-length") ?? 0) > 4_000) return noContent();

    if (rateLimited(clientIp(req))) return noContent();

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return noContent();

    const path = clean(body.path, 512);
    // /admin ไม่มี locale prefix ในโปรเจกต์นี้
    if (!path || !path.startsWith("/") || path === "/admin" || path.startsWith("/admin/")) return noContent();

    const seg = path.split("/")[1] ?? "";
    const locale = hasLocale(routing.locales, seg) ? seg : null;

    // referrer: นับเฉพาะเว็บภายนอก
    let host = referrerHost(clean(body.referrer, 1024));
    if (host && host === req.nextUrl.hostname.replace(/^www\./, "")) host = null;

    const utmSource = clean(body.utm_source, 100)?.toLowerCase() ?? null;
    const utmMedium = clean(body.utm_medium, 100)?.toLowerCase() ?? null;
    const utmCampaign = clean(body.utm_campaign, 150);

    const vid = req.cookies.get(VISITOR_COOKIE)?.value;
    const sid = req.cookies.get(SESSION_COOKIE)?.value;
    const visitorId = vid && UUID_RE.test(vid) ? vid : crypto.randomUUID();
    const hasSession = !!sid && UUID_RE.test(sid);
    const sessionId = hasSession ? sid! : crypto.randomUUID();

    // บันทึกไม่สำเร็จก็ยังต้องตั้งคุกกี้ ไม่งั้นทุกหน้าจะถูกนับเป็นผู้ชม/รอบใหม่
    try {
      const res = await fetch(`${url}/rest/v1/rpc/track_page_view`, {
        method: "POST",
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          p_path: path,
          p_locale: locale,
          p_visitor_id: visitorId,
          p_session_id: sessionId,
          p_is_entry: !hasSession,
          p_source: classifySource(utmSource, host),
          p_referrer_host: host,
          p_utm_source: utmSource,
          p_utm_medium: utmMedium,
          p_utm_campaign: utmCampaign,
          p_country: getCountry(req),
          p_device: detectDevice(ua),
        }),
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => "")).slice(0, 200);
        console.error(`[track] rpc failed: ${res.status} ${detail}`);
      }
    } catch (err) {
      console.error("[track] rpc error:", (err as Error).message);
    }

    const out = noContent();
    const secure = process.env.NODE_ENV === "production";
    out.cookies.set(VISITOR_COOKIE, visitorId, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: VISITOR_MAX_AGE });
    // ต่ออายุ session ทุกครั้งที่มีการเปิดหน้า (sliding 30 นาที)
    out.cookies.set(SESSION_COOKIE, sessionId, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_MAX_AGE });
    return out;
  } catch (err) {
    console.error("[track] error:", (err as Error).message);
    return noContent();
  }
}
