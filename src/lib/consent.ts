// ความยินยอมคุกกี้ (PDPA) — ใช้ร่วมกันทั้งฝั่ง server (/api/consent, /api/track) และ client (แบนเนอร์, tracker)
//
// คุกกี้ ms_consent = "v=<เวอร์ชันนโยบาย>&a=<0|1>&id=<uuid>"
// - ไม่ใช่ httpOnly เพื่อให้แบนเนอร์รู้ว่าเคยเลือกแล้ว (ไม่มีข้อมูลส่วนตัวในค่า)
// - ตั้งโดย /api/consent เท่านั้น ซึ่งบันทึกการเลือกลงตาราง cookie_consents ไปพร้อมกัน
// - เปลี่ยน CONSENT_VERSION เมื่อเพิ่มคุกกี้ประเภทใหม่ (เช่น Facebook Pixel) -> ผู้ชมทุกคนจะถูกถามใหม่

export const CONSENT_COOKIE = "ms_consent";
export const CONSENT_VERSION = "2026-12";
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 365; // 1 ปี แล้วถามใหม่

// event บนหน้าเว็บ
export const CONSENT_CHANGED_EVENT = "ms:consent-changed"; // หลังบันทึกการเลือกสำเร็จ
export const OPEN_COOKIE_SETTINGS_EVENT = "ms:open-cookie-settings"; // ปุ่ม "ตั้งค่าคุกกี้" ที่ footer

export type ConsentAction = "accept_all" | "reject_all" | "custom";
export type Consent = { version: string; analytics: boolean; id: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function serializeConsent(c: Consent): string {
  return new URLSearchParams({ v: c.version, a: c.analytics ? "1" : "0", id: c.id }).toString();
}

/** อ่านค่าคุกกี้ ms_consent; คืน null ถ้าไม่มี / รูปแบบผิด / เป็นเวอร์ชันเก่า (ต้องถามใหม่) */
export function parseConsent(raw: string | null | undefined): Consent | null {
  if (!raw) return null;
  try {
    const p = new URLSearchParams(raw);
    const version = p.get("v");
    const a = p.get("a");
    const id = p.get("id") ?? "";
    if (version !== CONSENT_VERSION || (a !== "0" && a !== "1") || !UUID_RE.test(id)) return null;
    return { version, analytics: a === "1", id };
  } catch {
    return null;
  }
}

/** ฝั่ง client: อ่านจาก document.cookie */
export function readConsentClient(): Consent | null {
  if (typeof document === "undefined") return null;
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${CONSENT_COOKIE}=`));
  return parseConsent(hit ? decodeURIComponent(hit.slice(CONSENT_COOKIE.length + 1)) : null);
}
