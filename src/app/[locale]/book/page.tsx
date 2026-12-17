import { getTranslations, setRequestLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import Header from "@/components/ui/Header";
import BookingForm from "@/components/booking/BookingForm";
import Footer from "@/components/ui/Footer";
import BookingFaq from "@/components/booking/BookingFaq";
import type { Package } from "@/types/database";

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ package?: string }>;
}) {
  const { locale } = await params;
  const { package: pkgId } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("booking");
  const tp = await getTranslations("packages");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("packages")
    .select("*")
    .eq("is_active", true)
    .order("sort_order")
    .order("price_thb");

  // ดู error ได้ที่ terminal ที่รัน npm run dev
  if (error) console.error("[book] load packages failed:", error.message);
  const packages = (data ?? []) as Package[];

  return (
    <>
      <Header />
      <main className="px-5 pb-24 pt-12 md:px-8 md:pt-16">
        <h1 className="font-display mx-auto mb-10 max-w-2xl text-[clamp(2rem,5vw,3.25rem)] md:mb-14">{t("title")}</h1>
        {packages.length === 0 ? (
          <p className="text-center text-espresso/60">{tp("empty")}</p>
        ) : (
          <BookingForm packages={packages} initialPackageId={pkgId} faq={<BookingFaq />} />
        )}
      </main>
      <Footer />
    </>
  );
}
