import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import LogoutButton from "@/components/admin/LogoutButton";
import AdminNav from "@/components/admin/AdminNav";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-espresso/10 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/admin/dashboard" className="font-display text-lg italic">
            Midnight <span className="text-rosewood">Shutter</span> <span className="ml-1 text-xs not-italic text-espresso/45">Admin</span>
          </Link>
          <div className="order-3 w-full md:order-2 md:w-auto"><AdminNav /></div>
          <div className="order-2 md:order-3"><LogoutButton /></div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 md:py-10">{children}</main>
    </div>
  );
}
