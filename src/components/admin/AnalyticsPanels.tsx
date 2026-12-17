// ส่วนแสดงผลหน้า /admin/dashboard/analytics (Server Components — ไม่มี JS ฝั่ง client)
// ธีมเดียวกับหน้า "ภาพรวม": card / espresso / rosewood
import { SOURCE_LABEL } from "@/lib/analytics/source";

export type AnalyticsSummary = {
  pageviews: number;
  sessions: number;
  visitors: number;
  sources: { source: string; sessions: number; visitors: number }[];
  campaigns: { utm_source: string; utm_medium: string; utm_campaign: string; sessions: number }[];
  countries: { country: string; visitors: number; pageviews: number }[];
  top_pages: { path: string; pageviews: number }[];
  daily: { day: string; pageviews: number; visitors: number }[];
};

const nf = new Intl.NumberFormat("th-TH");
const regionTh = new Intl.DisplayNames(["th"], { type: "region" });
const dayLabel = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });

const flag = (code: string) =>
  /^[A-Z]{2}$/.test(code) && code !== "XX"
    ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)))
    : "🏳️";

function countryName(code: string) {
  if (code === "XX") return "ไม่ทราบ";
  try {
    return regionTh.of(code) ?? code;
  } catch {
    return code;
  }
}

const panel = "rounded-2xl border border-espresso/10 bg-card p-5";
const th = "pb-2 text-left text-xs font-normal text-espresso/45";
const td = "py-2.5 text-sm";

export function StatCard({ label, hint, value }: { label: string; hint: string; value: number }) {
  return (
    <div className={panel}>
      <p className="text-sm text-espresso/60">{label}</p>
      <p className="font-display mt-2 text-[2.2rem] leading-none tabular-nums text-rosewood">{nf.format(value)}</p>
      <p className="mt-2 text-xs text-espresso/40">{hint}</p>
    </div>
  );
}

function Empty({ text = "ยังไม่มีข้อมูลในช่วงนี้" }: { text?: string }) {
  return <p className="rounded-xl border border-dashed border-espresso/15 px-4 py-6 text-center text-sm text-espresso/50">{text}</p>;
}

function Share({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-espresso/10 sm:w-20">
        <div className="h-full rounded-full bg-rosewood" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-espresso/50">{pct}%</span>
    </div>
  );
}

export function SourcesPanel({ rows }: { rows: AnalyticsSummary["sources"] }) {
  const total = rows.reduce((a, r) => a + r.sessions, 0);
  return (
    <section className={panel}>
      <h2 className="font-display mb-1 text-[1.2rem]">มาจากไหน</h2>
      <p className="mb-3 text-xs text-espresso/45">นับจากหน้าแรกที่เปิดในแต่ละ session</p>
      {rows.length === 0 ? <Empty /> : (
        <table className="w-full">
          <thead><tr><th className={th}>แหล่งที่มา</th><th className={`${th} text-right`}>Sessions</th><th className={`${th} text-right`}>สัดส่วน</th></tr></thead>
          <tbody className="divide-y divide-espresso/10">
            {rows.map((r) => (
              <tr key={r.source}>
                <td className={td}>{SOURCE_LABEL[r.source] ?? r.source}</td>
                <td className={`${td} text-right tabular-nums`}>{nf.format(r.sessions)}</td>
                <td className={td}><Share value={r.sessions} total={total} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function CountriesPanel({ rows }: { rows: AnalyticsSummary["countries"] }) {
  const total = rows.reduce((a, r) => a + r.visitors, 0);
  return (
    <section className={panel}>
      <h2 className="font-display mb-1 text-[1.2rem]">ประเทศ</h2>
      <p className="mb-3 text-xs text-espresso/45">จากตำแหน่งเซิร์ฟเวอร์ของ Vercel (ไม่เก็บ IP)</p>
      {rows.length === 0 ? <Empty /> : (
        <table className="w-full">
          <thead><tr><th className={th}>ประเทศ</th><th className={`${th} text-right`}>Visitors</th><th className={`${th} hidden text-right sm:table-cell`}>Pageviews</th><th className={`${th} text-right`}>สัดส่วน</th></tr></thead>
          <tbody className="divide-y divide-espresso/10">
            {rows.map((r) => (
              <tr key={r.country}>
                <td className={td}><span className="mr-2">{flag(r.country)}</span>{countryName(r.country)}</td>
                <td className={`${td} text-right tabular-nums`}>{nf.format(r.visitors)}</td>
                <td className={`${td} hidden text-right tabular-nums text-espresso/55 sm:table-cell`}>{nf.format(r.pageviews)}</td>
                <td className={td}><Share value={r.visitors} total={total} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function ListPanel({ title, note, head, rows, empty }: {
  title: string; note?: string; head: [string, string]; rows: [string, string | null, number][]; empty: string;
}) {
  return (
    <section className={panel}>
      <h2 className="font-display mb-1 text-[1.2rem]">{title}</h2>
      {note && <p className="mb-3 text-xs text-espresso/45">{note}</p>}
      {rows.length === 0 ? <Empty text={empty} /> : (
        <table className="w-full">
          <thead><tr><th className={th}>{head[0]}</th><th className={`${th} text-right`}>{head[1]}</th></tr></thead>
          <tbody className="divide-y divide-espresso/10">
            {rows.map(([main, sub, n], i) => (
              <tr key={i}>
                <td className={`${td} max-w-0 pr-3`}>
                  <span className="block truncate">{main}</span>
                  {sub && <span className="block truncate text-xs text-espresso/45">{sub}</span>}
                </td>
                <td className={`${td} w-24 text-right tabular-nums`}>{nf.format(n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function DailyPanel({ daily }: { daily: AnalyticsSummary["daily"] }) {
  const max = Math.max(1, ...daily.map((d) => d.pageviews));
  const label = (d: string) => dayLabel.format(new Date(`${d}T00:00:00Z`));
  return (
    <section className={panel}>
      <h2 className="font-display mb-3 text-[1.2rem]">รายวัน <span className="text-xs text-espresso/45">(pageviews · เวลาไทย)</span></h2>
      {daily.length === 0 ? <Empty /> : (
        <>
          <div className="flex h-36 items-end gap-1" role="img" aria-label="กราฟจำนวนการเปิดหน้ารายวัน">
            {daily.map((d) => (
              <div key={d.day} className="group flex h-full flex-1 flex-col justify-end">
                <div
                  className="min-h-[2px] rounded-t bg-rosewood/60 transition group-hover:bg-rosewood"
                  style={{ height: `${(d.pageviews / max) * 100}%` }}
                  title={`${label(d.day)}: ${nf.format(d.pageviews)} pageviews · ${nf.format(d.visitors)} visitors`}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-espresso/40">
            <span>{label(daily[0].day)}</span>
            <span>{label(daily[daily.length - 1].day)}</span>
          </div>
        </>
      )}
    </section>
  );
}

export type ConsentSummary = {
  total: number;
  accept_all: number;
  reject_all: number;
  custom: number;
  analytics_on: number;
  events: number;
};

export function ConsentPanel({ c }: { c: ConsentSummary }) {
  const pct = c.total > 0 ? Math.round((c.analytics_on / c.total) * 100) : 0;
  const rows: [string, number][] = [
    ["ยอมรับทั้งหมด", c.accept_all],
    ["ปฏิเสธ", c.reject_all],
    ["ตั้งค่าเอง", c.custom],
  ];
  return (
    <section className={panel}>
      <h2 className="font-display mb-1 text-[1.2rem]">การยินยอมคุกกี้ (PDPA)</h2>
      <p className="mb-4 text-xs text-espresso/45">นับตามการเลือกล่าสุดของผู้ชมแต่ละคนในช่วงนี้ · สถิติด้านบนนับเฉพาะผู้ที่ยินยอมคุกกี้สถิติ</p>
      {c.total === 0 ? <Empty text="ยังไม่มีผู้ชมกดเลือกในช่วงนี้" /> : (
        <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="text-center sm:pr-6">
            <p className="font-display text-[2.2rem] leading-none tabular-nums text-rosewood">{pct}%</p>
            <p className="mt-1 text-xs text-espresso/50">ยินยอมคุกกี้สถิติ</p>
            <p className="text-xs text-espresso/40">({nf.format(c.analytics_on)} / {nf.format(c.total)} คน)</p>
          </div>
          <table className="w-full">
            <tbody className="divide-y divide-espresso/10">
              {rows.map(([label, n]) => (
                <tr key={label}>
                  <td className={td}>{label}</td>
                  <td className={`${td} text-right tabular-nums`}>{nf.format(n)}</td>
                  <td className={td}><Share value={n} total={c.total} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
