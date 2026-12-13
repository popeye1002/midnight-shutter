"use client";

import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LogoutButton() {
  return (
    <button
      onClick={async () => {
        await createClient().auth.signOut();
        window.location.assign("/admin/login");
      }}
      className="flex items-center gap-1.5 text-sm opacity-70 hover:opacity-100"
    >
      <LogOut className="h-4 w-4" /> ออกจากระบบ
    </button>
  );
}
