import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { bkkToUtc, todayBkk } from "@/lib/time";
import {
  ConsentPanel,
  CountriesPanel,
  DailyPanel,
  ListPanel,
  SourcesPanel,
  StatCard,
  type AnalyticsSummary,
  type ConsentSummary,
} from "@/components/admin/AnalyticsPanels";

const RANGES = {
  today: { label: "วันนี้", days: 1 },
  "7d": { label: "7 วัน", days: 7 },
  "30d": { label: "30 วัน", days: 30 },
} as const;
type RangeKey = keyof typeof RANGES;

const DAY_MS = 24 * 3600 * 1000;

// นับตั้งแต่เที่ยงคืนเวลาไทยของวันแรกในช่วง ถึงตอนนี้ (+1 นาทีกันเวลาเครื่องคลาดเคลื่อน)
function rangeBounds(days: number) {
  const from = new Date(bkkToUtc(todayBkk(), "00:00").getTime() - (days - 1) * DAY_MS);
  const to = new Date(Date.now() + 60_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  await requireAdmin();
  const { range } = await searchParams;
  const key: RangeKey = range && range in RANGES ? (range as RangeKey) : "7d";

  const { from, to } = rangeBounds(RANGES[key].days);

  const supabase = await createClient();
  const [{ data, error }, consentRes] = await Promise.all([
    supabase.rpc("analytics_summary", { p_from: from, p_to: to }),
    supabase.rpc("cookie_consent_summary", { p_from: from, p_to: to }),
  ]);
  if (error) console.error("[analytics]", error.message);
  if (consentRes.error) console.error("[analytics] consent", consentRes.error.message);
  const s = data as AnalyticsSummary | null;
  const consent = consentRes.data as ConsentSummary | null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)]">สถิติผู้ชม</h1>
          <p className="mt-1 text-sm text-espresso/55">ยอดผู้ชม แหล่งที่มา และประเทศ (เวลาไทย) · นับเฉพาะผู้ชมที่ยินยอมคุกกี้สถิติ</p>
        </div>
        <nav className="flex gap-1 rounded-full border border-espresso/10 bg-card p-1" aria-label="ช่วงเวลา">
          {(Object.keys(RANGES) as RangeKey[]).map((k) => (
            <Link
              key={k}
              href={`/admin/dashboard/analytics?range=${k}`}
              aria-current={k === key ? "page" : undefined}
              className={`min-h-9 rounded-full px-4 py-1.5 text-sm transition ${k === key ? "bg-rosewood/15 text-rosewood" : "text-espresso/65 hover:text-espresso"}`}
            >
              {RANGES[k].label}
            </Link>
          ))}
        </nav>
      </div>

      {error || !s ? (
        <p className="rounded-2xl border border-red-600/25 bg-red-500/10 px-5 py-4 text-sm text-red-800">
          โหลดสถิติไม่สำเร็จ — ตรวจว่ารัน migration 0009 แล้ว{error ? ` (${error.message})` : ""}
        </p>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Pageviews" hint="จำนวนครั้งที่เปิดหน้า" value={s.pageviews} />
            <StatCard label="Sessions" hint="รอบการเข้าชม (เงียบ 30 นาที = รอบใหม่)" value={s.sessions} />
            <StatCard label="Visitors" hint="ผู้ชมไม่ซ้ำ (นับต่อเบราว์เซอร์)" value={s.visitors} />
          </section>

          {key !== "today" && <DailyPanel daily={s.daily} />}

          <div className="grid gap-4 lg:grid-cols-2">
            <SourcesPanel rows={s.sources} />
            <CountriesPanel rows={s.countries} />
          </div>

          {consent ? (
            <ConsentPanel c={consent} />
          ) : (
            <p className="rounded-2xl border border-dashed border-espresso/15 px-5 py-4 text-sm text-espresso/50">
              ยังดูข้อมูลการยินยอมคุกกี้ไม่ได้ — ตรวจว่ารัน migration 0010 แล้ว
            </p>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <ListPanel
              title="แคมเปญ (UTM)"
              note="ลิงก์ที่ติด utm_campaign เช่น แอด Meta / ลิงก์ใน LINE OA"
              head={["แคมเปญ", "Sessions"]}
              rows={s.campaigns.map((c) => [c.utm_campaign, `${c.utm_source} / ${c.utm_medium}`, c.sessions])}
              empty="ยังไม่มีลิงก์ที่ติด utm_campaign"
            />
            <ListPanel
              title="หน้ายอดนิยม"
              head={["หน้า", "Pageviews"]}
              rows={s.top_pages.map((p) => [p.path, null, p.pageviews])}
              empty="ยังไม่มีข้อมูลในช่วงนี้"
            />
          </div>
        </>
      )}
    </div>
  );
}
