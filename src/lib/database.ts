export type Locale = "th" | "en" | "zh-Hant" | "ko" | "ja";

export type Package = {
  id: string;
  title_th: string; title_en: string; title_zh: string;
  title_ko?: string | null; title_ja?: string | null;
  description_th: string | null; description_en: string | null; description_zh: string | null;
  description_ko?: string | null; description_ja?: string | null;
  duration_minutes: number;
  price_thb: number;
  price_usd: number;
  deposit_percent: number;
  is_active: boolean;
};

export type PortfolioItem = {
  id: string;
  category: string;
  category_id?: string | null;
  title_th: string | null; title_en: string | null; title_zh: string | null;
  title_ko?: string | null; title_ja?: string | null;
  image_url: string;
  display_order: number;
  is_featured: boolean;
  is_hero: boolean;
};

export type Category = {
  id: string;
  slug: string;
  title_th: string; title_en: string; title_zh: string;
  title_ko: string | null; title_ja: string | null;
  sort_order: number;
  is_active: boolean;
};

export type ContactPlatform = "line" | "facebook" | "instagram";

export type ContactLink = {
  platform: ContactPlatform;
  value: string;
  is_active: boolean;
  sort_order: number;
};

export type ContactChannel = "LINE" | "IG" | "WhatsApp" | "Email";
export type PaymentMethod = "promptpay" | "paypal" | "wise";
export type Currency = "THB" | "USD";
