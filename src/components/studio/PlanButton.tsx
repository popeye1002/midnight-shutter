"use client";

import type { RateGroupId, RateOptionId } from "@/lib/rates";

// ปุ่มใต้รายการราคา: เลื่อนลงไปฟอร์มวางแผนคิว พร้อมเลือกประเภทงาน/ระยะเวลาให้อัตโนมัติ
export default function PlanButton({ group, option, label }: { group: RateGroupId; option: RateOptionId; label: string }) {
  return (
    <a
      href="#plan"
      onClick={() => window.dispatchEvent(new CustomEvent("ms:plan", { detail: { group, option } }))}
      className="inline-flex min-h-12 items-center justify-center rounded-full border border-espresso/30 px-7 text-[0.95rem] text-espresso transition-colors hover:border-rosewood hover:bg-rosewood hover:text-white"
    >
      {label}
    </a>
  );
}
