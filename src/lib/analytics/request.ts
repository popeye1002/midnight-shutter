import type { NextRequest } from "next/server";

// ตัวช่วยฝั่ง server ที่ /api/track และ /api/consent ใช้ร่วมกัน

/** ประเทศจาก header ของโฮสต์: x-vercel-ip-country -> cf-ipcountry -> ANALYTICS_DEV_COUNTRY (เฉพาะ dev) */
export function getCountry(req: NextRequest): string | null {
  const raw =
    req.headers.get("x-vercel-ip-country") ??
    req.headers.get("cf-ipcountry") ??
    (process.env.NODE_ENV !== "production" ? process.env.ANALYTICS_DEV_COUNTRY ?? null : null);
  const c = raw?.trim().toUpperCase() ?? null;
  // XX = ไม่ทราบ, T1 = Tor (Cloudflare)
  return c && /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : null;
}

/** ข้อความจาก client: ตัดอักขระควบคุม ตัดความยาว คืน null ถ้าว่าง */
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
  return t || null;
}

/** กันเว็บอื่นยิงเข้ามา (เบราว์เซอร์รุ่นใหม่ส่ง sec-fetch-site เสมอ) */
export function isCrossSite(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  return !!site && site !== "same-origin";
}

/** IP สำหรับจำกัดอัตราเท่านั้น (ไม่บันทึกลงฐานข้อมูล) */
export function clientIp(req: NextRequest): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}

/** จำกัดอัตราแบบ in-memory ต่อ instance (แบบเดียวกับ /api/notify-line) */
export function createRateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()): boolean => {
    const mine = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (mine.length >= max) {
      hits.set(key, mine);
      return true;
    }
    mine.push(now);
    hits.set(key, mine);
    if (hits.size > 5000) for (const k of hits.keys()) if (!hits.get(k)?.some((t) => now - t < windowMs)) hits.delete(k);
    return false;
  };
}
