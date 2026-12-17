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

  const field = "min-h-12 w-full rounded-[6px] border border-espresso/20 bg-card px-4 text-base text-espresso outline-none transition-colors focus:border-rosewood";
  const chip = (on: boolean) =>
    `min-h-11 rounded-full border px-4 text-sm transition-colors ${on ? "border-rosewood bg-rosewood text-white" : "border-espresso/20 text-espresso hover:border-rosewood"}`;
  const label = "mb-2.5 block text-sm text-cocoa";
  const today = new Date();
  const minDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  return (
    <section id="plan" className="scroll-mt-24 bg-blush/60">
      <div className="mx-auto grid max-w-[1280px] gap-14 px-5 py-24 md:px-10 md:py-36 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-6">
          <h2 className="font-display text-[clamp(2.4rem,5vw,4rem)]">{t("title")}</h2>
          <p className="mt-6 max-w-md text-cocoa">{t("subtitle")}</p>

          <div className="mt-14 space-y-8">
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
        <aside className="lg:sticky lg:top-28 lg:col-span-5 lg:col-start-8 lg:self-start">
          <div className="rounded-[8px] bg-card p-6 shadow-[0_30px_60px_-40px_rgba(90,50,50,0.35)] md:p-9">
            {total !== null && (
              <div className="flex items-end justify-between gap-4 border-b border-espresso/10 pb-6">
                <div>
                  <p className="text-sm text-cocoa">{t("estimate")}</p>
                  <p className="font-display mt-1 text-[2.6rem] tabular-nums leading-none text-espresso">{money(total)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-cocoa">{t("depositLabel")}</p>
                  <p className="text-xl tabular-nums text-rosewood">{money(depositOf(total, group.options.find((o) => o.id === optionId)?.depositPercent))}</p>
                </div>
              </div>
            )}

            <label className="mt-5 block">
              <span className="mb-2 block text-sm text-cocoa">{t("summary")}</span>
              <textarea
                readOnly
                value={summary}
                rows={10}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full resize-none rounded-[6px] border border-espresso/10 bg-paper p-4 text-sm leading-relaxed text-espresso/85 outline-none focus:border-rosewood"
              />
            </label>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <a
                href={lineOaMessageUrl(summary)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-rosewood px-5 text-white transition-colors hover:bg-rosewood-deep"
              >
                <MessageCircle className="h-4 w-4" aria-hidden /> {t("sendLine")}
              </a>
              <button
                type="button"
                onClick={copy}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-espresso/25 px-5 text-espresso transition-colors hover:border-rosewood hover:text-rosewood"
              >
                {copyState === "done" ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copyState === "done" ? t("copied") : t("copy")}
              </button>
            </div>
            <p aria-live="polite" className="mt-2 min-h-5 text-xs text-rosewood">{copyState === "fail" ? t("copyFail") : ""}</p>

            <div className="mt-3 flex flex-col gap-2.5 border-t border-espresso/10 pt-5 text-sm">
              <a href={LINE_OA_ADD_URL} target="_blank" rel="noopener noreferrer" className="ms-link text-cocoa hover:text-rosewood">
                {t("addFriend", { id: LINE_OA_ID })}
              </a>
              <Link href="/book" className="ms-link text-cocoa hover:text-rosewood">
                {t("onlineBook")}
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
