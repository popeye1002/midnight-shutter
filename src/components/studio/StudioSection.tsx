import { getTranslations } from "next-intl/server";
import PhotoSlot from "@/components/ui/PhotoSlot";
import LocationIndex from "./LocationIndex";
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
  { key: "morning", from: 7, to: 9, label: "07:00–09:00", tone: "bg-petal" },
  { key: "golden", from: 16.5, to: 18, label: "16:30–18:00", tone: "bg-champagne" },
  { key: "evening", from: 18, to: 19.5, label: "18:00–19:30", tone: "bg-dusk" },
] as const;
const pct = (h: number) => `${((h - DAY_START) / (DAY_END - DAY_START)) * 100}%`;

export default async function StudioSection() {
  const t = await getTranslations("studio");
  const places = PLACES.map((p) => ({ key: p.key, file: p.file, name: t(p.key), note: t(`${p.key}Note`) }));

  return (
    <section id="studio" className="scroll-mt-24 bg-blush/60">
      <div className="mx-auto max-w-[1280px] px-5 py-24 md:px-10 md:py-36">
        {/* ทีม — ซ่อนอยู่ (SHOW_TEAM_SECTION = false ใน lib/site-config.ts) เปลี่ยนเป็น true เพื่อแสดงกลับ */}
        {SHOW_TEAM_SECTION && (
          <div className="mb-28 grid gap-12 md:grid-cols-12 md:gap-8">
            <div className="md:col-span-4">
              <h2 className="font-display text-[clamp(2.2rem,4.4vw,3.6rem)]">{t("title")}</h2>
              <p className="mt-6 max-w-sm text-cocoa">{t("body")}</p>
            </div>
            <ul className="grid grid-cols-2 gap-5 md:col-span-7 md:col-start-6 md:gap-8">
              {TEAM.map((m, i) => (
                <li key={m.key} className={i === 1 ? "mt-16" : ""}>
                  <PhotoSlot file={m.file} alt={t(`${m.key}Name`)} hint={t(`${m.key}Role`)} className="aspect-[4/5] w-full rounded-[2px]" />
                  <p className="font-display mt-5 text-[1.5rem]">{t(`${m.key}Name`)}</p>
                  <p className="text-sm text-champagne-ink">{t(`${m.key}Role`)}</p>
                  <p className="mt-2 text-sm text-cocoa">{t(`${m.key}Bio`)}</p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* โลเคชันหลัก: รูปใหญ่ + สารบัญชื่อสถานที่ */}
        <h2 className="font-display mb-12 text-[clamp(2.2rem,4.4vw,3.6rem)] md:mb-16">{t("locationsTitle")}</h2>
        <LocationIndex places={places} />

        {/* ช่วงแสง: แถบเวลาทั้งวัน + คำอธิบาย 3 ช่วง */}
        <div className="mt-28 md:mt-40">
          <h3 className="font-display text-[clamp(1.9rem,3.4vw,2.7rem)]">{t("lightTitle")}</h3>

          <div className="mt-10">
            <div className="relative h-[3px] bg-espresso/10" aria-hidden>
              {LIGHT.map((l) => (
                <span
                  key={l.key}
                  className={`absolute -inset-y-[3px] ${l.tone}`}
                  style={{ left: pct(l.from), width: `calc(${pct(l.to)} - ${pct(l.from)})` }}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-between text-[11px] tabular-nums text-cocoa" aria-hidden>
              {[6, 9, 12, 15, 18, 20].map((h) => (
                <span key={h}>{String(h).padStart(2, "0")}:00</span>
              ))}
            </div>
          </div>

          <ul className="mt-12 grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-espresso/15">
            {LIGHT.map((l) => (
              <li key={l.key} className="md:px-8 md:first:pl-0 md:last:pr-0">
                <div className="flex items-center gap-3">
                  <span aria-hidden className={`h-2 w-6 ${l.tone}`} />
                  <span className="text-sm tabular-nums text-champagne-ink">{l.label}</span>
                </div>
                <p className="font-display mt-4 text-[1.6rem]">{t(l.key)}</p>
                <p className="mt-2 text-[0.95rem] text-cocoa">{t(`${l.key}Note`)}</p>
              </li>
            ))}
          </ul>
          <p className="mt-10 text-xs text-cocoa">{t("lightNote")}</p>
        </div>
      </div>
    </section>
  );
}
