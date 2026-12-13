import { getTranslations } from "next-intl/server";
import PhotoSlot from "@/components/ui/PhotoSlot";
import { SHOW_TEAM_SECTION } from "@/lib/site-config";

// ทีมงาน + โลเคชันหลัก + ช่วงแสงแนะนำ
// รูปที่ต้องเตรียม: public/images/team/team-srimek.jpg, team-admin.jpg (แนวตั้ง 4:5)
// และ public/images/locations/loc-wat-arun.jpg, loc-wat-pho.jpg, loc-bridge.jpg, loc-bkk-nonthaburi.jpg (แนวนอน 4:3)
const TEAM = [
  { key: "photographer", file: "team/team-srimek.jpg" },
  { key: "admin", file: "team/team-admin.jpg" },
] as const;

const PLACES = [
  { key: "watArun", file: "locations/loc-wat-arun.jpg" },
  { key: "watPho", file: "locations/loc-wat-pho.jpg" },
  { key: "bridge", file: "locations/loc-bridge.jpg" },
  { key: "outside", file: "locations/loc-bkk-nonthaburi.jpg" },
] as const;

// ช่วงแสงโดยประมาณ (ชั่วโมงแบบทศนิยม) วาดบนแถบเวลา 06:00–20:00
const DAY_START = 6;
const DAY_END = 20;
const LIGHT = [
  { key: "morning", from: 7, to: 9, label: "07:00–09:00", tone: "bg-cream/70" },
  { key: "golden", from: 16.5, to: 18, label: "16:30–18:00", tone: "bg-gold" },
  { key: "evening", from: 18, to: 19.5, label: "18:00–19:30", tone: "bg-[#41508a]" },
] as const;
const pct = (h: number) => `${((h - DAY_START) / (DAY_END - DAY_START)) * 100}%`;

export default async function StudioSection() {
  const t = await getTranslations("studio");

  return (
    <section id="studio" className="scroll-mt-24 border-b border-cream/10">
      <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 md:py-28">
        {/* ทีม — ซ่อนอยู่ (SHOW_TEAM_SECTION = false ใน lib/site-config.ts) เปลี่ยนเป็น true เพื่อแสดงกลับ */}
        {SHOW_TEAM_SECTION && (
        <div className="grid gap-12 md:grid-cols-[1fr_1.2fr] md:gap-16">
          <div>
            <h2 className="font-display text-[clamp(2rem,4.2vw,3.2rem)]">{t("title")}</h2>
            <p className="mt-5 max-w-md text-cream/70">{t("body")}</p>
          </div>
          <ul className="grid grid-cols-2 gap-4 md:gap-6">
            {TEAM.map((m) => (
              <li key={m.key} className="lift">
                <PhotoSlot file={m.file} alt={t(`${m.key}Name`)} hint={t(`${m.key}Role`)} className="aspect-[4/5] w-full rounded-2xl" />
                <p className="mt-4 text-xs text-gold-soft">{t(`${m.key}Role`)}</p>
                <p className="font-display mt-1 text-[1.4rem]">{t(`${m.key}Name`)}</p>
                <p className="mt-2 text-sm text-cream/65">{t(`${m.key}Bio`)}</p>
              </li>
            ))}
          </ul>
        </div>
        )}

        {/* โลเคชัน */}
        <h3 className={`font-display ${SHOW_TEAM_SECTION ? "mt-24" : ""} text-[clamp(1.6rem,3vw,2.2rem)]`}>{t("locationsTitle")}</h3>
        <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PLACES.map((p) => (
            <li key={p.key} className="lift group overflow-hidden rounded-2xl border border-cream/10 bg-night-2 hover:border-gold/40">
              <div className="overflow-hidden">
                <PhotoSlot
                  file={p.file}
                  alt={t(p.key)}
                  hint={t(p.key)}
                  className="aspect-[4/3] w-full transition duration-700 group-hover:scale-[1.04]"
                />
              </div>
              <div className="p-5">
                <p className="font-display text-[1.3rem]">{t(p.key)}</p>
                <p className="mt-1.5 text-sm text-cream/65">{t(`${p.key}Note`)}</p>
              </div>
            </li>
          ))}
        </ul>

        {/* ช่วงแสง: แถบเวลาทั้งวัน + การ์ดอธิบาย */}
        <h3 className="font-display mt-24 text-[clamp(1.6rem,3vw,2.2rem)]">{t("lightTitle")}</h3>
        <div className="mt-8 rounded-2xl border border-cream/10 bg-night-2 p-5 md:p-8">
          <div className="relative h-3 rounded-full bg-night-3" aria-hidden>
            {LIGHT.map((l) => (
              <span
                key={l.key}
                className={`absolute inset-y-0 rounded-full ${l.tone}`}
                style={{ left: pct(l.from), width: `calc(${pct(l.to)} - ${pct(l.from)})` }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] tabular-nums text-mist" aria-hidden>
            {[6, 9, 12, 15, 18, 20].map((h) => (
              <span key={h}>{String(h).padStart(2, "0")}:00</span>
            ))}
          </div>

          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {LIGHT.map((l) => (
              <li key={l.key} className="rounded-xl bg-night-3/60 p-5">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${l.tone}`} />
                  <span className="font-display text-[1.25rem]">{t(l.key)}</span>
                </div>
                <p className="mt-2 text-lg tabular-nums text-gold-soft">{l.label}</p>
                <p className="mt-1 text-sm text-cream/65">{t(`${l.key}Note`)}</p>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs text-mist">{t("lightNote")}</p>
        </div>
      </div>
    </section>
  );
}
