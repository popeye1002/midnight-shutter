import { defineRouting } from "next-intl/routing";
import { createNavigation } from "next-intl/navigation";

export const routing = defineRouting({
  locales: ["th", "en", "zh-Hant", "ko", "ja"],
  defaultLocale: "th",
  localePrefix: "always", // ทุกหน้าต้องมี /th /en /zh-Hant /ko /ja นำหน้า
});

export type Locale = (typeof routing.locales)[number];

// ใช้ Link / useRouter / usePathname ชุดนี้แทนของ next/navigation เพื่อให้ locale ถูกต้องเสมอ
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
