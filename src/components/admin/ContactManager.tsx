"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { contactHref, PLATFORMS } from "@/lib/contact";
import { inputCls } from "@/types/admin";
import type { ContactLink, ContactPlatform } from "@/types/database";

const META: Record<ContactPlatform, { name: string; hint: string; example: string }> = {
  line: { name: "LINE", hint: "ใส่ LINE ID (ขึ้นต้น @ ถ้าเป็นบัญชีทางการ) หรือวางลิงก์เต็ม", example: "@midnightshutter" },
  facebook: { name: "Facebook", hint: "ใส่ชื่อผู้ใช้ของเพจ/โปรไฟล์ หรือวางลิงก์เต็ม", example: "midnightshutter" },
  instagram: { name: "Instagram", hint: "ใส่ชื่อผู้ใช้ (มีหรือไม่มี @ ก็ได้) หรือวางลิงก์เต็ม", example: "midnight.shutter" },
};

type Row = { value: string; is_active: boolean };

export default function ContactManager({ links, loadError }: { links: ContactLink[]; loadError: string | null }) {
  const router = useRouter();
  const supabase = createClient();
  const initial = Object.fromEntries(
    PLATFORMS.map((p) => {
      const l = links.find((x) => x.platform === p);
      return [p, { value: l?.value ?? "", is_active: l?.is_active ?? true }];
    })
  ) as Record<ContactPlatform, Row>;
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(loadError ? "โหลดข้อมูลไม่สำเร็จ: " + loadError + " (ถ้ายังไม่ได้รัน migration 0006 ให้รันก่อน)" : null);
  const [saved, setSaved] = useState(false);

  const set = (p: ContactPlatform, patch: Partial<Row>) => {
    setSaved(false);
    setRows((r) => ({ ...r, [p]: { ...r[p], ...patch } }));
  };

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    // ตรวจทุกช่องก่อนบันทึก: ถ้ากรอกแล้วต้องแปลงเป็นลิงก์ได้
    for (const p of PLATFORMS) {
      const v = rows[p].value.trim();
      if (v && !contactHref(p, v)) {
        return setError(`${META[p].name}: ค่าไม่ถูกต้อง ใช้ได้เฉพาะ ID/ชื่อผู้ใช้ (ตัวอักษร ตัวเลข . _ -) หรือลิงก์ที่ขึ้นต้นด้วย https://`);
      }
    }

    setBusy(true);
    try {
      for (const [i, p] of PLATFORMS.entries()) {
        const v = rows[p].value.trim();
        const exists = links.some((l) => l.platform === p);
        if (!v) {
          if (exists) {
            // ช่องที่ล้างค่า = ลบรายการนั้น
            const { error: err } = await supabase.from("contact_links").delete().eq("platform", p);
            if (err) throw err;
          }
          continue;
        }
        const { data, error: err } = await supabase
          .from("contact_links")
          .upsert({ platform: p, value: v, is_active: rows[p].is_active, sort_order: i + 1 }, { onConflict: "platform" })
          .select("platform");
        if (err) throw err;
        if (!data?.length) throw new Error("ไม่มีสิทธิ์บันทึก (ลองล็อกอินใหม่)");
      }
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError("บันทึกไม่สำเร็จ: " + ((err as { message?: string }).message ?? "ไม่ทราบสาเหตุ"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSave} className="space-y-5 rounded-2xl border border-espresso/10 bg-card p-5">
      <p className="text-sm opacity-70">
        ปุ่มติดต่อจะแสดงลอยมุมขวาล่างทุกหน้า และในส่วน “ติดต่อเรา” ท้ายหน้าแรก · ล้างช่องให้ว่างเพื่อลบช่องทางนั้น
      </p>
      {PLATFORMS.map((p) => {
        const href = contactHref(p, rows[p].value);
        return (
          <div key={p} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={`c-${p}`} className="font-medium">{META[p].name}</label>
              <label className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={rows[p].is_active} onChange={(e) => set(p, { is_active: e.target.checked })} />
                แสดงบนหน้าเว็บ
              </label>
            </div>
            <input
              id={`c-${p}`}
              className={inputCls}
              value={rows[p].value}
              maxLength={300}
              placeholder={META[p].example}
              onChange={(e) => set(p, { value: e.target.value })}
            />
            <p className="text-xs opacity-50">{META[p].hint}</p>
            {rows[p].value.trim() && (
              href ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-sky-700 underline">
                  ลิงก์ที่ลูกค้าจะเปิด: {href}
                </a>
              ) : (
                <p className="text-xs text-red-700">ค่านี้ไม่ถูกต้อง</p>
              )
            )}
          </div>
        );
      })}
      {error && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700">{error}</p>}
      {saved && <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">บันทึกแล้ว</p>}
      <button disabled={busy} className="flex items-center gap-2 rounded-full bg-rosewood px-5 py-2 text-sm text-white disabled:opacity-50">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        บันทึก
      </button>
    </form>
  );
}
