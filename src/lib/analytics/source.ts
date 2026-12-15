// จัดกลุ่ม "มาจากไหน" ให้เป็นชื่อสั้น ๆ อ่านง่ายในหน้า Admin
// ลำดับความสำคัญ: utm_source > referrer host > (direct)

const UTM_ALIASES: Record<string, string> = {
  fb: "facebook",
  "facebook.com": "facebook",
  meta: "facebook",
  ig: "instagram",
  "instagram.com": "instagram",
  tt: "tiktok",
  "line.me": "line",
  lineoa: "line",
};

const HOST_RULES: [RegExp, string][] = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, "facebook"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)(line\.me|line-apps\.com)$/, "line"],
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "x"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)naver\.com$/, "naver"],
  [/(^|\.)baidu\.com$/, "baidu"],
  [/(^|\.)yahoo\.[a-z.]+$/, "yahoo"],
  [/(^|\.)(xiaohongshu\.com|xhslink\.com)$/, "xiaohongshu"],
];

export function referrerHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

export function classifySource(utmSource: string | null, host: string | null): string {
  if (utmSource) {
    const s = utmSource.trim().toLowerCase();
    return UTM_ALIASES[s] ?? s;
  }
  if (host) {
    for (const [re, name] of HOST_RULES) if (re.test(host)) return name;
    return host;
  }
  return "(direct)";
}

export function detectDevice(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|android(?!.*mobile)/i.test(ua)) return "tablet";
  if (/mobi|iphone|android/i.test(ua)) return "mobile";
  return "desktop";
}

// ชื่อที่แสดงในหน้า Admin
export const SOURCE_LABEL: Record<string, string> = {
  "(direct)": "เข้าตรง / แอปที่ไม่ส่งที่มา",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  line: "LINE",
  google: "Google",
  bing: "Bing",
  youtube: "YouTube",
  x: "X (Twitter)",
  naver: "Naver",
  baidu: "Baidu",
  yahoo: "Yahoo",
  xiaohongshu: "Xiaohongshu (小红书)",
};
