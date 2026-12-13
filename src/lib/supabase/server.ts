import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// ใช้ใน Server Components / Server Actions / Route Handlers
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // เรียกจาก Server Component ที่เขียน cookie ไม่ได้ -> ปล่อยผ่าน
            // (proxy.ts จะ refresh session ให้แล้ว)
          }
        },
      },
    }
  );
}

/**
 * ตรวจสิทธิ์ Admin ซ้ำในทุกหน้า/Server Action ของ /admin
 * (ไม่พึ่ง proxy ชั้นเดียว) คืนค่า user ถ้าเป็น admin, ไม่งั้นคืน null
 */
export async function getAdminUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.app_metadata?.role !== "admin") return null;
  return user;
}
