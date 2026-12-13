"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

// พื้นหลัง Hero: รูปเดียวแสดงนิ่ง ๆ / หลายรูปสลับเลือนทุก 6 วินาที (หยุดสลับถ้าผู้ใช้ตั้งค่าลดการเคลื่อนไหว)
// ตัวบอกจำนวนรูปด้านล่างขวา กดข้ามไปรูปที่ต้องการได้
export default function HeroSlides({ urls }: { urls: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (urls.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % urls.length), 6000);
    return () => window.clearInterval(timer);
  }, [urls.length, index]);

  return (
    <>
      {urls.map((url, i) => (
        <Image
          key={url}
          src={url}
          alt=""
          fill
          priority={i === 0}
          sizes="100vw"
          className={`-z-10 object-cover object-[50%_25%] transition-opacity duration-1000 ${i === index ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      {urls.length > 1 && (
        <div className="absolute bottom-3 left-[calc(1.25rem-0.5rem)] z-10 flex md:bottom-8 md:left-[calc(max(2rem,(100vw-1200px)/2+2rem)-0.5rem)]">
          {urls.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`${i + 1} / ${urls.length}`}
              aria-current={i === index ? "true" : undefined}
              className="flex h-8 w-8 items-center justify-center"
            >
              <span className={`block h-0.5 w-6 rounded-full transition-colors ${i === index ? "bg-porcelain" : "bg-porcelain/35"}`} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
