"use client";

import { useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createClient();

    const { data, error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err || !data.user) {
      setError("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
      setLoading(false);
      return;
    }
    // บัญชีที่ไม่ใช่ admin ต้องไม่ค้างอยู่ในระบบ
    if (data.user.app_metadata?.role !== "admin") {
      await supabase.auth.signOut();
      setError("บัญชีนี้ไม่มีสิทธิ์เข้าหลังบ้าน");
      setLoading(false);
      return;
    }
    window.location.assign("/admin/dashboard"); // โหลดเต็มหน้าเพื่อให้ cookie session ถูกส่งไปที่ proxy
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-2xl border border-espresso/10 bg-card p-8">
        <div className="text-center">
          <Lock className="mx-auto mb-3 h-8 w-8" />
          <h1 className="text-xl font-semibold">Midnight Shutter</h1>
          <p className="text-sm opacity-60">เข้าสู่ระบบหลังบ้าน</p>
        </div>
        <input
          type="email" required autoComplete="email" placeholder="อีเมล"
          value={email} onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-espresso/15 px-3 py-2 text-sm outline-none focus:border-rosewood"
        />
        <input
          type="password" required autoComplete="current-password" placeholder="รหัสผ่าน"
          value={password} onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border border-espresso/15 px-3 py-2 text-sm outline-none focus:border-rosewood"
        />
        {error && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-full bg-rosewood py-2.5 text-sm font-medium text-white disabled:opacity-50">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          เข้าสู่ระบบ
        </button>
      </form>
    </main>
  );
}
