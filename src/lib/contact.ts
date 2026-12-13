import type { ContactPlatform } from "@/types/database";

export const PLATFORMS: ContactPlatform[] = ["line", "facebook", "instagram"];

// ตัวอักษรที่อนุญาตใน ID/แฮนเดิล (กันอักขระแปลก ๆ ต่อท้าย URL)
const HANDLE = /^[A-Za-z0-9._-]{1,100}$/;

function safeHttpUrl(v: string): string | null {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * แปลงค่าที่ Admin กรอก (ลิงก์เต็ม หรือ ID/แฮนเดิล) เป็นลิงก์ที่กดได้
 * คืน null ถ้าค่าไม่ถูกต้อง (จะไม่แสดงปุ่ม แทนที่จะแสดงลิงก์เสีย)
 *  - ขึ้นต้น http(s):// -> ใช้ตามนั้น (เฉพาะ http/https)
 *  - LINE: "@abc" -> LINE Official Account / "abc" -> ID ส่วนตัว
 *  - Facebook / Instagram: ใส่ชื่อผู้ใช้ได้ทั้งแบบมีและไม่มี @
 */
export function contactHref(platform: ContactPlatform, raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return safeHttpUrl(v);
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(v)) return safeHttpUrl("https://" + v);

  if (platform === "line") {
    if (v.startsWith("@")) return HANDLE.test(v.slice(1)) ? `https://line.me/R/ti/p/@${v.slice(1)}` : null;
    return HANDLE.test(v) ? `https://line.me/ti/p/~${v}` : null;
  }
  const handle = v.replace(/^@/, "");
  if (!HANDLE.test(handle)) return null;
  return platform === "facebook" ? `https://www.facebook.com/${handle}` : `https://www.instagram.com/${handle}`;
}
