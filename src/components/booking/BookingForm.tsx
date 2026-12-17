"use client";

import { notifyLine } from "@/lib/notify-line-client";
import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, CheckCircle2, Loader2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { compressToWebp } from "@/lib/image-compress";
import { pick } from "@/lib/localized";
import { calcAmounts, currencyFor, formatMoney, priceLabel } from "@/lib/pricing";
import { dayRangeUtc, formatTimeBkk, generateSlots, todayBkk, type Interval, type Slot } from "@/lib/time";
import type { ContactChannel, Locale, Package, PaymentMethod } from "@/types/database";

const CHANNELS: ContactChannel[] = ["LINE", "IG", "WhatsApp", "Email"];
const METHODS: PaymentMethod[] = ["promptpay", "paypal", "wise"];
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const input =
  "w-full rounded-xl border border-espresso/20 bg-card px-4 py-3 text-base outline-none transition placeholder:text-espresso/35 focus:border-rosewood focus:ring-2 focus:ring-rosewood/25";

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-2xl bg-card p-5 shadow-[0_1px_2px_rgba(90,50,50,0.18)] ring-1 ring-espresso/10 md:p-7">
      <legend className="float-left mb-1 flex w-full items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rosewood text-sm text-white">{n}</span>
        <span className="font-display text-[1.35rem]">{title}</span>
      </legend>
      <div className="clear-both space-y-4 pt-1">{children}</div>
    </fieldset>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-espresso/80">{label}</span>
      {children}
    </label>
  );
}

function PromptPayQr({ missingLabel }: { missingLabel: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <p className="rounded-xl bg-amber-400/10 px-4 py-3 text-amber-200">{missingLabel}</p>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/images/payment/promptpay-qr.png" alt="PromptPay QR" width={220} height={220}
      onError={() => setFailed(true)}
      className="mx-auto rounded-xl border border-espresso/10 bg-card p-2"
    />
  );
}

export default function BookingForm({ packages, initialPackageId, faq }: { packages: Package[]; initialPackageId?: string; faq?: React.ReactNode }) {
  const t = useTranslations("booking");
  const tp = useTranslations("packages");
  const locale = useLocale() as Locale;
  const supabase = useMemo(() => createClient(), []);

  const [pkgId, setPkgId] = useState(packages.find((p) => p.id === initialPackageId)?.id ?? "");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState(false);
  const [reload, setReload] = useState(0);
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<ContactChannel>("LINE");
  const [contact, setContact] = useState("");
  const [place, setPlace] = useState("");
  const [notes, setNotes] = useState("");
  const [people, setPeople] = useState(2);
  const [method, setMethod] = useState<PaymentMethod>(locale === "th" ? "promptpay" : "paypal");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneCode, setDoneCode] = useState<string | null>(null);

  const pkg = packages.find((p) => p.id === pkgId);
  const currency = currencyFor(method);
  const amounts = pkg ? calcAmounts(pkg, currency, people) : null;
  const intlInfo = method === "paypal" ? process.env.NEXT_PUBLIC_PAYPAL_EMAIL : process.env.NEXT_PUBLIC_WISE_DETAILS;

  // โหลดคิวที่ไม่ว่าง (bookings ผ่าน RPC + blocked_dates) ของวันที่เลือก
  useEffect(() => {
    if (!pkg || !date) { setSlots([]); return; }
    let cancelled = false;
    (async () => {
      setLoadingSlots(true);
      setSlotsError(false);
      setSlot(null);
      const { start, end } = dayRangeUtc(date);
      const [busyRes, blockedRes] = await Promise.all([
        supabase.rpc("get_busy_slots", { range_start: start.toISOString(), range_end: end.toISOString() }),
        supabase.from("blocked_dates").select("blocked_date,start_time_utc,end_time_utc").eq("blocked_date", date),
      ]);
      if (cancelled) return;
      // ถ้าโหลดคิวไม่สำเร็จ ห้ามแสดงว่าว่างทั้งหมด (จะทำให้ลูกค้าเลือกเวลาที่ชนกัน)
      if (busyRes.error || blockedRes.error) {
        console.error("[book] load availability failed:", busyRes.error?.message, blockedRes.error?.message);
        setSlots([]);
        setSlotsError(true);
        setLoadingSlots(false);
        return;
      }
      const blocked = blockedRes.data ?? [];
      if (blocked.some((b) => !b.start_time_utc)) {
        setSlots(generateSlots(date, pkg.duration_minutes, [{ start: new Date(0), end: new Date(8.64e15) }]));
      } else {
        const busy: Interval[] = [...(busyRes.data ?? []), ...blocked].map((r: { start_time_utc: string; end_time_utc: string }) => ({
          start: new Date(r.start_time_utc), end: new Date(r.end_time_utc),
        }));
        setSlots(generateSlots(date, pkg.duration_minutes, busy));
      }
      setLoadingSlots(false);
    })();
    return () => { cancelled = true; };
  }, [pkg, date, supabase, reload]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!pkg || !slot || !amounts || !name.trim() || !contact.trim() || !file) {
      setError(t("errors.required"));
      return;
    }
    if (channel === "Email" && !EMAIL_RE.test(contact.trim())) {
      setError(t("errors.email"));
      return;
    }
    if (!file.type.startsWith("image/")) {
      setError(t("errors.imageOnly"));
      return;
    }
    setSubmitting(true);
    try {
      const id = crypto.randomUUID();
      const code = "MS-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
      const slipPath = `${id}/slip.webp`;

      let slip: File;
      try {
        slip = await compressToWebp(file);
      } catch {
        setError(t("errors.imageOnly"));
        return;
      }
      const up = await supabase.storage.from("payment-slips").upload(slipPath, slip, { contentType: "image/webp" });
      if (up.error) throw new Error("upload");

      // anon มีสิทธิ์ INSERT อย่างเดียว -> ห้ามใช้ .select() ต่อท้าย
      const { error: insErr } = await supabase.from("bookings").insert({
        id,
        booking_code: code,
        package_id: pkg.id,
        customer_name: name.trim(),
        customer_locale: locale,
        contact_channel: channel,
        contact_value: contact.trim(),
        location: place.trim() || null,
        shoot_date: date,
        start_time_utc: slot.start.toISOString(),
        end_time_utc: slot.end.toISOString(),
        total_price: amounts.total,       // DB trigger คำนวณทับอีกครั้งเสมอ
        deposit_amount: amounts.deposit,
        currency,
        payment_method: method,
        slip_url: slipPath,
        status: "pending_payment",
        notes: notes.trim() || null,
        people_count: people,
      });

      if (insErr) {
        if (insErr.code === "23P01" || /slot_blocked|start_in_past/.test(insErr.message)) {
          setError(t("errors.slotTaken"));
          setReload((n) => n + 1);
        } else {
          setError(t("errors.generic"));
        }
        return;
      }
      // แจ้งเตือน LINE แอดมิน (non-blocking: ไม่รอผล ไม่กระทบการแสดงหน้ายืนยัน)
      notifyLine({
        code, customerName: name.trim(), packageName: pkg.title_th || pkg.title_en,
        startUtc: slot.start.toISOString(), endUtc: slot.end.toISOString(),
        depositAmount: amounts.deposit, totalAmount: amounts.total, currency,
        paymentMethod: method, contactChannel: channel, contactValue: contact.trim(),
        location: place.trim() || null, notes: notes.trim() || null, slipAttached: true, locale, people,
      });
      setDoneCode(code);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError((err as Error).message === "upload" ? t("errors.upload") : t("errors.generic"));
    } finally {
      setSubmitting(false);
    }
  }

  if (doneCode) {
    return (
      <div className="ms-rise mx-auto max-w-lg rounded-3xl bg-card p-8 text-center shadow-[0_1px_2px_rgba(90,50,50,0.18)] ring-1 ring-espresso/10 md:p-12">
        <CheckCircle2 className="mx-auto mb-5 h-12 w-12 text-rosewood" aria-hidden />
        <h2 className="font-display text-[1.9rem]">{t("success.title")}</h2>
        <p className="mx-auto mt-3 max-w-sm text-espresso/70">{t("success.body", { channel })}</p>
        <div className="mt-8 rounded-2xl bg-espresso/[0.05] px-6 py-5">
          <p className="text-sm text-espresso/60">{t("success.code")}</p>
          <p className="mt-1 select-all font-mono text-[1.75rem] font-semibold tracking-wide">{doneCode}</p>
        </div>
      </div>
    );
  }

  // ตัวบอกขั้นตอน: คำนวณจาก state เดิมล้วน ๆ (ไม่มี state ใหม่)
  const stepsState = [
    { label: t("steps.package"), done: !!pkg },
    { label: t("steps.datetime"), done: !!slot },
    { label: t("steps.contact"), done: !!slot && !!name.trim() && !!contact.trim() },
    { label: t("steps.payment"), done: !!file },
  ];
  const currentStep = stepsState.findIndex((st) => !st.done);

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-2xl space-y-5">
      <ol className="grid grid-cols-4 gap-2" aria-label={t("title")}>
        {stepsState.map((st, i) => {
          const isCurrent = i === currentStep || (currentStep === -1 && i === 3);
          return (
            <li key={st.label} aria-current={isCurrent ? "step" : undefined} className="min-w-0">
              <span className={`block h-1 rounded-full transition-colors ${st.done || isCurrent ? "bg-rosewood" : "bg-espresso/15"}`} />
              <span
                className={`mt-2 flex items-center gap-1 text-xs leading-snug ${
                  isCurrent ? "font-medium text-espresso" : st.done ? "text-espresso/70" : "text-espresso/40"
                } ${isCurrent ? "" : "max-sm:hidden"}`}
              >
                {st.done ? <Check className="h-3.5 w-3.5 shrink-0 text-rosewood" aria-hidden /> : <span className="tabular-nums">{i + 1}</span>}
                <span className="truncate">{st.label}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <Section n={1} title={t("steps.package")}>
        <div className="grid gap-3">
          {packages.map((p) => {
            const selected = pkgId === p.id;
            return (
              <label
                key={p.id}
                className={`relative block cursor-pointer rounded-xl border p-4 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-rosewood md:p-5 ${
                  selected ? "border-rosewood bg-espresso/[0.05] ring-1 ring-rosewood" : "border-espresso/15 hover:border-espresso/40"
                }`}
              >
                <input type="radio" name="pkg" className="sr-only" checked={selected} onChange={() => { setPkgId(p.id); setDate(""); setSlot(null); }} />
                <span className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <span className="min-w-0">
                    <span className="font-display block text-[1.2rem]">{pick(p, "title", locale)}</span>
                    <span className="mt-0.5 block text-sm text-espresso/60">
                      {tp("duration", { minutes: p.duration_minutes })} · {tp("deposit", { percent: p.deposit_percent })}
                    </span>
                    {pick(p, "description", locale) && (
                      <span className="mt-1 block text-sm text-rosewood/90">{pick(p, "description", locale)}</span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center justify-between gap-2 font-medium sm:justify-end sm:text-right">
                    {priceLabel(p, locale)}
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${selected ? "border-rosewood bg-rosewood text-white" : "border-espresso/25"}`}>
                      {selected && <Check className="h-3 w-3" aria-hidden />}
                    </span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        {pkg && (
          <label className="mt-1 flex items-center justify-between gap-4 rounded-xl border border-espresso/15 px-4 py-3">
            <span>
              <span className="block text-sm">{t("people")}</span>
              {Number(pkg.extra_person_thb ?? 0) > 0 && (
                <span className="block text-xs text-espresso/60">
                  {t("peopleExtra", { from: (pkg.base_people ?? 2) + 1, price: formatMoney(Number(currency === "THB" ? pkg.extra_person_thb : pkg.extra_person_usd), currency, locale) })}
                </span>
              )}
            </span>
            <input
              type="number" inputMode="numeric" min={1} max={30} value={people}
              onChange={(e) => setPeople(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
              className="h-12 w-20 rounded-xl border border-espresso/20 bg-card px-3 text-center text-base outline-none focus:border-rosewood"
            />
          </label>
        )}
      </Section>

      {pkg && (
        <Section n={2} title={t("steps.datetime")}>
          <p className="text-sm text-espresso/60">{t("timezoneNote")}</p>
          <input type="date" min={todayBkk()} value={date} onChange={(e) => setDate(e.target.value)} aria-label={t("steps.datetime")} className={input} />
          {date && (loadingSlots ? (
            <p className="flex items-center gap-2 text-sm text-espresso/60"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("loadingSlots")}</p>
          ) : slotsError ? (
            <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{t("errors.loadSlots")}</p>
          ) : slots.some((s) => s.available) ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {slots.map((s) => {
                const chosen = slot?.start.getTime() === s.start.getTime();
                return (
                  <button
                    type="button" key={s.start.toISOString()} disabled={!s.available} onClick={() => setSlot(s)}
                    aria-pressed={chosen}
                    className={`min-h-12 rounded-xl border px-3 text-sm tabular-nums transition ${
                      chosen ? "border-rosewood bg-rosewood text-white" : "border-espresso/15 hover:border-espresso/45"
                    } disabled:cursor-not-allowed disabled:border-espresso/10 disabled:bg-espresso/[0.03] disabled:line-through disabled:opacity-40`}
                  >
                    {formatTimeBkk(s.start)}–{formatTimeBkk(s.end)}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl bg-espresso/[0.05] px-4 py-3 text-sm text-espresso/70">{t("noSlots")}</p>
          ))}
          {slot && <p className="text-sm text-espresso/60">{formatTimeBkk(slot.start)}–{formatTimeBkk(slot.end)} (GMT+7)</p>}
        </Section>
      )}

      {slot && (
        <Section n={3} title={t("steps.contact")}>
          <Field label={t("name")}>
            <input className={input} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </Field>
          <Field label={t("contactValue")}>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="sm:w-36 sm:shrink-0">
              <select className={input} aria-label={t("steps.contact")} value={channel} onChange={(e) => setChannel(e.target.value as ContactChannel)}>
                {CHANNELS.map((c) => <option key={c}>{c}</option>)}
              </select>
              </div>
              <input
                className={`${input} min-w-0 sm:flex-1`}
                inputMode={channel === "Email" ? "email" : undefined}
                autoCapitalize="none"
                placeholder={channel === "Email" ? "name@example.com" : undefined}
                value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200}
              />
            </div>
          </Field>
          <Field label={t("location")}>
            <input className={input} value={place} onChange={(e) => setPlace(e.target.value)} />
          </Field>
          <Field label={t("notes")}>
            <textarea className={input} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
          </Field>
        </Section>
      )}

      {/* คำถามที่พบบ่อย: แสดงตลอด ก่อนขั้นชำระมัดจำและปุ่มยืนยันจอง */}
      {faq}

      {slot && name.trim() && contact.trim() && amounts && (
        <Section n={4} title={t("steps.payment")}>
          <div className="grid gap-2.5 sm:grid-cols-3" role="group" aria-label={t("steps.payment")}>
            {METHODS.map((m) => (
              <button type="button" key={m} onClick={() => setMethod(m)} aria-pressed={method === m}
                className={`min-h-12 rounded-xl border px-3 text-sm transition ${method === m ? "border-rosewood bg-rosewood text-white" : "border-espresso/15 hover:border-espresso/45"}`}>
                {t(`methods.${m}`)}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-rosewood/30 bg-blush p-5 text-espresso md:p-6">
            <p className="flex items-baseline justify-between gap-4 text-sm text-espresso/70"><span>{t("total")}</span><span className="tabular-nums">{formatMoney(amounts.total, currency, locale)}</span></p>
            <p className="mt-3 flex items-baseline justify-between gap-4 border-t border-espresso/15 pt-3">
              <span>{t("depositDue")}</span>
              <span className="font-display text-[1.9rem] tabular-nums">{formatMoney(amounts.deposit, currency, locale)}</span>
            </p>
          </div>

          {method === "promptpay" ? (
            <div className="text-center text-sm">
              <p className="mb-4 text-espresso/70">{t("promptpayHint")}</p>
              <PromptPayQr missingLabel={t("qrMissing")} />
              <p className="mt-3 font-medium">{process.env.NEXT_PUBLIC_PROMPTPAY_ACCOUNT_NAME}</p>
            </div>
          ) : (
            <div className="rounded-xl border border-espresso/15 p-4 text-sm">
              <p className="mb-2 text-espresso/70">{t("intlHint")}</p>
              <p className="whitespace-pre-line font-medium">
                {intlInfo || t("paymentInfoMissing")}
              </p>
            </div>
          )}

          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-espresso/25 px-4 py-7 text-center transition hover:border-rosewood has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-rosewood">
            <Upload className="h-6 w-6 text-rosewood" aria-hidden />
            <span className="break-all text-sm font-medium">{file ? file.name : t("slip")}</span>
            <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="sr-only" />
          </label>

          {error && <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

          {/* ปุ่มยืนยันลอยติดขอบล่างบนมือถือ กดได้เสมอไม่ต้องเลื่อนหา */}
          <div className="sticky bottom-3 z-20 pt-2">
            <button type="submit" disabled={submitting} className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-rosewood text-base font-medium text-white shadow-[0_12px_28px_-8px_rgba(142,74,82,0.35)] transition hover:bg-rosewood-deep disabled:opacity-50">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {submitting ? t("submitting") : t("submit")}
            </button>
          </div>
        </Section>
      )}
    </form>
  );
}
