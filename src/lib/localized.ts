import type { Locale } from "@/types/database";

// คอลัมน์ในฐานข้อมูลใช้ท้ายชื่อ: th / en / zh / ko / ja  (zh-Hant -> zh)
const SUFFIX: Record<string, string> = { th: "th", en: "en", "zh-Hant": "zh", ko: "ko", ja: "ja" };

// เลือกฟิลด์ตามภาษา เช่น title_ko ; ถ้าภาษานั้นว่าง -> ใช้อังกฤษ -> ไทย
export function pick<T extends object>(
  row: T,
  base: "title" | "description",
  locale: string
): string {
  const r = row as Record<string, unknown>;
  const suffix = SUFFIX[locale] ?? "en";
  for (const s of [suffix, "en", "th"]) {
    const v = r[`${base}_${s}`];
    if (typeof v === "string" && v.trim() !== "") return v;
  }
  return "";
}

export type { Locale };
