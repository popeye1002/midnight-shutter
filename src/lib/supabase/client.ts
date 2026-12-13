import { createBrowserClient } from "@supabase/ssr";

// ใช้ใน Client Components (ฟอร์มจอง, อัปโหลดสลิป, หน้า Admin ฝั่ง client)
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
