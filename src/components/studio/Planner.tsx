"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { LINE_OA_ADD_URL, LINE_OA_ID, lineOaMessageUrl } from "@/lib/line-oa";
import { depositOf, estimateThb, formatThb, type RateGroup, type RateGroupId, type RateOptionId } from "@/lib/rates";

// ฟอร์มวางแผนคิว (ไม่บันทึกลงฐานข้อมูล): สรุปข้อความ -> คัดลอก หรือเปิดแชต LINE OA พร้อมข้อความ
// การจองจริง + แนบสลิป ยังอยู่ที่หน้า /book ตามเดิม
const TIMES = ["morning", "golden", "evening", "any"] as const;
const PLACES = ["watArun", "watPho", "bridge", "outside", "other"] as const;

export default function Planner({ groups }: { groups: RateGroup[] }) {
  const t = useTranslations("planner");
  const tr = useTranslations("rates");
  const ts = useTranslations("studio");
  const locale = useLocale();

  const [groupId, setGroupId] = useState<RateGroupId>(groups[0].id);
  const [optionId, setOptionId] = useState<RateOptionId>(groups[0].options[0].id);
  const [date, setDate] = useState("");
  const [time, setTime] = useState<(typeof TIMES)[number]>("golden");
  const [place, setPlace] = useState<(typeof PLACES)[number]>("watArun");
  const [people, setPeople] = useState(2);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "done" | "fail">("idle");

  const group = groups.find((g) => g.id === groupId) ?? groups[0];

  // รับค่าจากปุ่ม "จองแพ็กเกจนี้" บนการ์ดราคา
  useEffect(() => {
    const onPlan = (e: Event) => {
      const d = (e as CustomEvent<{ group: RateGroupId; option: RateOptionId }>).detail;
      setGroupId(d.group);
      setOptionId(d.option);
    };
    window.addEventListener("ms:plan", onPlan);
    return () => window.removeEventListener("ms:plan", onPlan);
  }, []);

  function pickGroup(id: RateGroupId) {
    setGroupId(id);
    setOptionId((groups.find((g) => g.id === id) ?? groups[0]).options[0].id);
  }

  const total = estimateThb(group, optionId, people);
  const money = (n: number) => formatThb(n, locale);
  const timeLabel = (k: (typeof TIMES)[number]) => (k === "any" ? t("timeAny") : ts(k));
  const placeLabel = (k: (typeof PLACES)[number]) => (k === "other" ? t("locationOther") : ts(k));
  const dateLabel = date
    ? new Intl.DateTimeFormat(locale === "zh-Hant" ? "zh-TW" : locale, { dateStyle: "full", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))
    : t("notSet");

  const summary = useMemo(() => {
    const lines = [
      t("greeting"),
      "",
      `${t("type")}: ${tr(groupId)}`,
      `${t("option")}: ${tr(optionId)}`,
      `${t("date")}: ${dateLabel}`,
      `${t("time")}: ${timeLabel(time)}`,
      `${t("location")}: ${placeLabel(place)}`,
      `${t("people")}: ${people}`,
    ];
    if (name.trim()) lines.push(`${t("name")}: ${name.trim()}`);
    if (note.trim()) lines.push(`${t("note")}: ${note.trim()}`);
    if (total !== null) lines.push("", t("estimateLine", { total: money(total), deposit: money(depositOf(total, group.options.find((o) => o.id === optionId)?.depositPercent)) }));
    return lines.join("\n");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, optionId, dateLabel, time, place, people, name, note, total, locale]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopyState("done");
    } catch {
      setCopyState("fail");
    }
    setTimeout(() => setCopyState("idle"), 2500);
  }

  const field = "min-h-12 w-full rounded-xl border border-cream/15 bg-night-3 px-4 text-base text-cream outline-none transition focus:border-gold";
  const chip = (on: boolean) =>
    `min-h-11 rounded-full border px-4 text-sm transition ${on ? "border-gold bg-gold text-night" : "border-cream/15 text-cream/80 hover:border-gold/60"}`;
  const label = "mb-2 block text-sm text-mist";
  const today = new Date();
  const minDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  return (
    <section id="plan" className="scroll-mt-24 border-b border-cream/10">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-20 md:px-8 md:py-28 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <div>
          <h2 className="font-display text-[clamp(2rem,4.2vw,3.2rem)]">{t("title")}</h2>
          <p className="mt-4 max-w-lg text-cream/70">{t("subtitle")}</p>

          <div className="mt-10 space-y-7">
            <fieldset>
              <legend className={label}>{t("type")}</legend>
              <div className="flex flex-wrap gap-2">
                {groups.map((g) => (
                  <button key={g.id} type="button" aria-pressed={groupId === g.id} onClick={() => pickGroup(g.id)} className={chip(groupId === g.id)}>
                    {tr(g.id)}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={label}>{t("option")}</legend>
              <div className="flex flex-wrap gap-2">
                {group.options.map((o) => (
                  <button key={o.id} type="button" aria-pressed={optionId === o.id} onClick={() => setOptionId(o.id)} className={chip(optionId === o.id)}>
                    {tr(o.id)} · {money(o.priceThb)}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className={label}>{t("date")}</span>
                <input type="date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} className={field} />
              </label>
              <label className="block">
                <span className={label}>{t("people")}</span>
                <input
                  type="number" inputMode="numeric" min={1} max={30} value={people}
                  onChange={(e) => setPeople(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
                  className={field}
                />
              </label>
            </div>

            <fieldset>
              <legend className={label}>{t("time")}</legend>
              <div className="flex flex-wrap gap-2">
                {TIMES.map((k) => (
                  <button key={k} type="button" aria-pressed={time === k} onClick={() => setTime(k)} className={chip(time === k)}>
                    {timeLabel(k)}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className={label}>{t("location")}</span>
              <select value={place} onChange={(e) => setPlace(e.target.value as (typeof PLACES)[number])} className={field}>
                {PLACES.map((k) => <option key={k} value={k}>{placeLabel(k)}</option>)}
              </select>
            </label>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className={label}>{t("name")}</span>
                <input value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} className={field} />
              </label>
              <label className="block">
                <span className={label}>{t("note")}</span>
                <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className={field} />
              </label>
            </div>
          </div>
        </div>

        {/* สรุป + ปุ่มส่ง */}
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-3xl border border-gold/25 bg-night-2 p-6 md:p-8">
            {total !== null && (
              <div className="flex items-end justify-between gap-4 border-b border-cream/10 pb-5">
                <div>
                  <p className="text-sm text-mist">{t("estimate")}</p>
                  <p className="font-display text-[2.2rem] tabular-nums leading-none text-cream">{money(total)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-mist">{t("depositLabel")}</p>
                  <p className="text-xl tabular-nums text-gold-soft">{money(depositOf(total, group.options.find((o) => o.id === optionId)?.depositPercent))}</p>
                </div>
              </div>
            )}

            <label className="mt-5 block">
              <span className="mb-2 block text-sm text-mist">{t("summary")}</span>
              <textarea
                readOnly
                value={summary}
                rows={10}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full resize-none rounded-xl border border-cream/10 bg-night-3 p-4 text-sm leading-relaxed text-cream/85 outline-none focus:border-gold"
              />
            </label>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <a
                href={lineOaMessageUrl(summary)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gold px-5 font-medium text-night transition hover:bg-gold-soft"
              >
                <MessageCircle className="h-4 w-4" aria-hidden /> {t("sendLine")}
              </a>
              <button
                type="button"
                onClick={copy}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-cream/20 px-5 text-cream transition hover:border-gold-soft hover:text-gold-soft"
              >
                {copyState === "done" ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copyState === "done" ? t("copied") : t("copy")}
              </button>
            </div>
            <p aria-live="polite" className="mt-2 min-h-5 text-xs text-gold-soft">{copyState === "fail" ? t("copyFail") : ""}</p>

            <div className="mt-3 flex flex-col gap-2 border-t border-cream/10 pt-5 text-sm">
              <a href={LINE_OA_ADD_URL} target="_blank" rel="noopener noreferrer" className="text-cream/75 underline decoration-cream/25 underline-offset-4 hover:text-gold-soft">
                {t("addFriend", { id: LINE_OA_ID })}
              </a>
              <Link href="/book" className="text-cream/75 underline decoration-cream/25 underline-offset-4 hover:text-gold-soft">
                {t("onlineBook")}
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
