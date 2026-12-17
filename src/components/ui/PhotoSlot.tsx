"use client";

import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";

/**
 * ช่องรูปที่ยังรอรูปจริงของ Midnight Shutter
 * `file` คือพาธใต้ public/images/ เช่น "locations/loc-wat-arun.jpg" → public/images/locations/loc-wat-arun.jpg
 * (ถ้าส่งชื่อไฟล์เฉยๆ ไม่มีโฟลเดอร์ จะไปหาที่ public/images/ms/ ตามเดิม)
 * ถ้ายังไม่มีไฟล์ จะแสดงกรอบ Placeholder ตามสัดส่วน พร้อมชื่อไฟล์ที่ต้องใส่
 * ถ้าส่ง `src` มา (เช่น รูปผลงานจาก Supabase) จะใช้รูปนั้นก่อน
 */
export default function PhotoSlot({
  file,
  src,
  alt,
  className = "",
  hint,
}: {
  file: string;
  src?: string;
  alt: string;
  className?: string; // ใส่ aspect-ratio ผ่าน class เช่น aspect-[4/5]
  hint?: string;
}) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const path = file.includes("/") ? file : `ms/${file}`;
  const url = src ?? `/images/${path}`;
  const name = file.split("/").pop() ?? file;

  // รูปที่โหลดไม่สำเร็จก่อนหน้าเว็บพร้อมใช้งาน (hydrate) จะไม่ยิง onError ซ้ำ จึงเช็กสถานะเองอีกรอบ
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, [url]);

  if (failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center gap-2 overflow-hidden bg-blush text-center text-cocoa ${className}`}
        role="img"
        aria-label={alt}
        data-placeholder={`public/images/${path}`}
      >
        <div aria-hidden className="absolute inset-3 rounded-[inherit] border border-dashed border-rosewood/30" />
        <Camera className="h-6 w-6 text-rosewood/70" aria-hidden />
        <span className="px-4 text-xs leading-snug">
          {hint ? <span className="block text-espresso/70">{hint}</span> : null}
          <span className="font-mono text-[11px] text-rosewood/80">{name}</span>
        </span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={img}
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
