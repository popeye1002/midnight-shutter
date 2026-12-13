import { setRequestLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import Header from "@/components/ui/Header";
import Hero from "@/components/home/Hero";
import Gallery from "@/components/gallery/Gallery";
import StudioSection from "@/components/studio/StudioSection";
import RateCards from "@/components/studio/RateCards";
import Planner from "@/components/studio/Planner";
import ContactSection from "@/components/contact/ContactSection";
import Footer from "@/components/ui/Footer";
import type { Category, Package, PortfolioItem } from "@/types/database";
import { groupsFromPackages } from "@/lib/rates";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const supabase = await createClient();
  const [itemsRes, catRes, pkgRes] = await Promise.all([
    supabase.from("portfolio_items").select("*").order("pin_order", { ascending: true, nullsFirst: false }).order("display_order"),
    supabase.from("categories").select("*").eq("is_active", true).order("sort_order"),
    supabase.from("packages").select("*").eq("is_active", true).order("sort_order").order("price_thb"),
  ]);
  // error จะแสดงที่ terminal ที่รัน npm run dev
  if (itemsRes.error) console.error("[home] load portfolio failed:", itemsRes.error.message);
  if (catRes.error) console.error("[home] load categories failed:", catRes.error.message);
  if (pkgRes.error) console.error("[home] load packages failed:", pkgRes.error.message);
  // ราคาหน้าแรกมาจากตาราง packages ชุดเดียวกับหน้าจองและหน้า Admin
  const groups = groupsFromPackages((pkgRes.data ?? []) as Package[]);

  const items = (itemsRes.data ?? []) as PortfolioItem[];
  const categories = (catRes.data ?? []) as Category[];
  // การ์ดโพลาลอยด์ใน Hero: รูปที่ Admin ตั้งเป็น Hero ก่อน แล้วเติมด้วยรูปผลงานที่ติดดาว/ล่าสุด (สูงสุด 3 รูป)
  const heroUrls = [
    ...items.filter((i) => i.is_hero),
    ...items.filter((i) => !i.is_hero && i.is_featured),
    ...items.filter((i) => !i.is_hero && !i.is_featured),
  ].slice(0, 3).map((i) => i.image_url);

  return (
    <>
      <Header />
      <main>
        <Hero imageUrls={heroUrls} groups={groups} />
        <StudioSection />
        <Gallery items={items} categories={categories} />
        <RateCards groups={groups} />
        <Planner groups={groups} />
        <ContactSection />
      </main>
      <Footer />
    </>
  );
}
