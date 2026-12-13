"use client";

import type { RateGroupId, RateOptionId } from "@/lib/rates";

// ปุ่มบนการ์ดแพ็กเกจ: เลื่อนลงไปฟอร์มวางแผนคิว พร้อมเลือกประเภทงาน/ระยะเวลาให้อัตโนมัติ
export default function PlanButton({ group, option, label }: { group: RateGroupId; option: RateOptionId; label: string }) {
  return (
    <a
      href="#plan"
      onClick={() => window.dispatchEvent(new CustomEvent("ms:plan", { detail: { group, option } }))}
      className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold px-6 text-[0.95rem] font-medium text-night transition hover:bg-gold-soft"
    >
      {label}
    </a>
  );
}
