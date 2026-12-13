import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { updateSession } from "@/lib/supabase/middleware";

const handleI18n = createIntlMiddleware(routing);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ---- /admin : ไม่มี locale prefix, ป้องกันด้วย Supabase Auth + role admin ----
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const { response, user, isAdmin } = await updateSession(request);
    const isLoginPage = pathname.startsWith("/admin/login");

    if (!user || !isAdmin) {
      if (isLoginPage) return response;

      const url = request.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = "";
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }

    // admin ที่ login แล้ว ไม่ต้องเห็นหน้า login อีก
    if (isLoginPage || pathname === "/admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/admin/dashboard";
      url.search = "";
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }

    return response;
  }

  // ---- หน้าสาธารณะ : จัดการ /[locale] ด้วย next-intl ----
  return handleI18n(request);
}

export const config = {
  // ข้าม api, _next, _vercel และไฟล์ที่มีนามสกุล (รูป, favicon ฯลฯ)
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
