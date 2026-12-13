import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/supabase/server";

// เรียกที่ต้นทุกหน้า /admin/dashboard/* (layout ไม่ render ซ้ำตอนเปลี่ยนหน้าในแอป จึงต้องเช็กซ้ำในแต่ละหน้า)
export async function requireAdmin() {
  const user = await getAdminUser();
  if (!user) redirect("/admin/login");
  return user;
}
