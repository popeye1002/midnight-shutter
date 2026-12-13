// ราคาหน้าแรก (การ์ดแพ็กเกจ + ฟอร์มวางแผนคิว)
// แหล่งข้อมูลหลัก = ตาราง packages ใน Supabase (ชุดเดียวกับหน้า /book และหน้า Admin -> แพ็กเกจ)
// RATE_GROUPS ด้านล่างเป็นค่าสำรองตาม Source of Truth ใช้เฉพาะตอนโหลดแพ็กเกจจากฐานข้อมูลไม่ได้
import type { Package, ServiceType } from "@/types/database";

export type RateGroupId = ServiceType;
export type RateOptionId = "halfHour" | "hour" | "halfDay" | "fullDay";

export type RateOption = { id: RateOptionId; priceThb: number; depositPercent: number; people?: string; packageId?: string };
export type RateGroup = {
  id: RateGroupId;
  options: RateOption[];
  extraThb: number; // ค่าคนเพิ่มต่อคน (0 = ไม่คิด)
  basePeople: number;
  photo: string; // ไฟล์รูปประจำการ์ดใน public/images/packages/
};

export const DEPOSIT_PERCENT = 10;
const PHOTO: Record<RateGroupId, string> = {
  costume: "packages/package-costume.jpg",
  graduation: "packages/package-graduation.jpg",
  ordination: "packages/package-ordination.jpg",
};
const ORDER: RateGroupId[] = ["costume", "graduation", "ordination"];

export const RATE_GROUPS: RateGroup[] = [
  { id: "costume", extraThb: 200, basePeople: 2, photo: PHOTO.costume, options: [
    { id: "halfHour", priceThb: 1000, depositPercent: 10, people: "1–2" },
    { id: "hour", priceThb: 1500, depositPercent: 10, people: "1–2" },
  ] },
  { id: "graduation", extraThb: 0, basePeople: 2, photo: PHOTO.graduation, options: [
    { id: "halfDay", priceThb: 3500, depositPercent: 10 },
    { id: "fullDay", priceThb: 5000, depositPercent: 10 },
  ] },
  { id: "ordination", extraThb: 0, basePeople: 2, photo: PHOTO.ordination, options: [
    { id: "halfDay", priceThb: 5000, depositPercent: 10 },
    { id: "fullDay", priceThb: 9000, depositPercent: 10 },
  ] },
];

const optionIdFor = (minutes: number): RateOptionId =>
  minutes <= 30 ? "halfHour" : minutes <= 60 ? "hour" : minutes <= 300 ? "halfDay" : "fullDay";

/** สร้างกลุ่มราคาจากแพ็กเกจในฐานข้อมูล (เฉพาะที่ระบุประเภทงาน) — ไม่มีเลยจะใช้ค่าสำรอง */
export function groupsFromPackages(pkgs: Package[]): RateGroup[] {
  const groups = ORDER.map((id): RateGroup | null => {
    const rows = pkgs
      .filter((p) => p.service_type === id && p.is_active)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.duration_minutes - b.duration_minutes);
    if (!rows.length) return null;
    const base = rows[0].base_people ?? 2;
    const extra = Number(rows[0].extra_person_thb ?? 0);
    return {
      id,
      basePeople: base,
      extraThb: extra,
      photo: PHOTO[id],
      options: rows.map((p) => ({
        id: optionIdFor(p.duration_minutes),
        priceThb: Number(p.price_thb),
        depositPercent: p.deposit_percent,
        people: extra > 0 ? (base > 1 ? `1–${base}` : "1") : undefined,
        packageId: p.id,
      })),
    };
  }).filter((g): g is RateGroup => g !== null);
  return groups.length ? groups : RATE_GROUPS;
}

export const depositOf = (thb: number, percent = DEPOSIT_PERCENT) => Math.round((thb * percent) / 100);

/** ราคาประมาณ: คิดค่าคนเพิ่มตั้งแต่คนที่ base_people + 1 (ตรงกับสูตรในฐานข้อมูล) */
export function estimateThb(group: RateGroup, optionId: RateOptionId, people: number): number | null {
  const opt = group.options.find((o) => o.id === optionId);
  if (!opt) return null;
  return opt.priceThb + Math.max(0, Math.floor(people) - group.basePeople) * group.extraThb;
}

export const formatThb = (n: number, locale: string) =>
  new Intl.NumberFormat(locale === "zh-Hant" ? "zh-TW" : locale, { style: "currency", currency: "THB", maximumFractionDigits: 0 }).format(n);
