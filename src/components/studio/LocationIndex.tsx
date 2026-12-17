"use client";

import { useState } from "react";
import PhotoSlot from "@/components/ui/PhotoSlot";

export type LocationItem = { key: string; file: string; name: string; note: string };

// รายชื่อโลเคชันแบบสารบัญนิตยสาร: ชี้/แตะ/โฟกัสที่ชื่อ แล้วรูปใหญ่ด้านซ้ายเปลี่ยนตาม
export default function LocationIndex({ places }: { places: LocationItem[] }) {
  const [active, setActive] = useState(0);
  const current = places[active] ?? places[0];

  return (
    <div className="grid gap-10 md:grid-cols-12 md:gap-8">
      <div className="md:col-span-5">
        <PhotoSlot
          key={current.file}
          file={current.file}
          alt={current.name}
          hint={current.name}
          className="arch ms-fade aspect-[4/5] w-full"
        />
      </div>

      <ul className="border-t border-espresso/15 md:col-span-6 md:col-start-7 md:self-end">
        {places.map((p, i) => {
          const on = i === active;
          return (
            <li key={p.key} className="border-b border-espresso/15">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                className="group grid w-full grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 py-6 text-left md:py-7"
              >
                <span className={`font-display text-[clamp(1.6rem,3vw,2.3rem)] transition-colors ${on ? "text-rosewood" : "text-espresso group-hover:text-rosewood"}`}>
                  {p.name}
                </span>
                <span aria-hidden className={`h-px w-10 self-center bg-rosewood transition-opacity ${on ? "opacity-100" : "opacity-0"}`} />
                <span className="col-span-2 max-w-md text-[0.95rem] text-cocoa">{p.note}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
