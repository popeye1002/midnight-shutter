import { MessageCircle } from "lucide-react";
import type { ContactPlatform } from "@/types/database";

// lucide-react เวอร์ชันนี้ไม่มีไอคอนแบรนด์ จึงใช้ SVG เองสำหรับ Facebook / Instagram
function FacebookGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.7c0-.9.3-1.5 1.6-1.5h1.6V4.5c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.1H7.8v3h2.7V21h3Z" />
    </svg>
  );
}

function InstagramGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden className={className}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PlatformIcon({ platform, className }: { platform: ContactPlatform; className?: string }) {
  if (platform === "facebook") return <FacebookGlyph className={className} />;
  if (platform === "instagram") return <InstagramGlyph className={className} />;
  return <MessageCircle className={className} aria-hidden />;
}

export const PLATFORM_STYLE: Record<ContactPlatform, string> = {
  line: "bg-[#06C755] text-white",
  facebook: "bg-[#1877F2] text-white",
  instagram: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white",
};
