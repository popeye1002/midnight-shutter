import type { Currency, Package, PaymentMethod } from "@/types/database";

export const currencyFor = (m: PaymentMethod): Currency =>
  m === "promptpay" ? "THB" : "USD";

export const formatMoney = (amount: number, currency: Currency, locale: string) =>
  new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "THB" ? 0 : 2,
  }).format(amount);

// ไทย: แสดงเฉพาะ THB / EN และ zh-Hant: แสดง THB และ USD
export function priceLabel(pkg: Package, locale: string): string {
  const thb = formatMoney(pkg.price_thb, "THB", locale);
  if (locale === "th") return thb;
  return `${thb} / ${formatMoney(pkg.price_usd, "USD", locale)}`;
}

// สูตรเดียวกับฟังก์ชัน public.booking_total ในฐานข้อมูล (ฐานข้อมูลคำนวณทับอีกครั้งเสมอ)
export function calcAmounts(pkg: Package, currency: Currency, people?: number) {
  const base = pkg.base_people ?? 2;
  const extraEach = currency === "THB" ? Number(pkg.extra_person_thb ?? 0) : Number(pkg.extra_person_usd ?? 0);
  const extra = Math.max(0, Math.floor(people ?? base) - base) * extraEach;
  const total = (currency === "THB" ? Number(pkg.price_thb) : Number(pkg.price_usd)) + extra;
  const deposit = Math.round(total * pkg.deposit_percent) / 100;
  return { total, deposit };
}
