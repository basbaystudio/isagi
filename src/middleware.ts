import { NextResponse, type NextRequest } from "next/server";

// İyimser kontrol: oturum çerezi yoksa giriş sayfasına yönlendirir.
// Asıl yetki doğrulaması her sayfa ve işlemde sunucu tarafında yapılır (src/lib/auth.ts).
// req.nextUrl basePath'i (/isagi) otomatik yönetir.
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const has = req.cookies.has("isagi_session");
  const go = (p: string) => {
    const url = req.nextUrl.clone();
    const [path, query] = p.split("?");
    url.pathname = path;
    url.search = query ? `?${query}` : "";
    return NextResponse.redirect(url);
  };
  if (pathname.startsWith("/admin") && !pathname.startsWith("/admin/giris") && !has) return go("/admin/giris");
  if (pathname.startsWith("/firma") && !has) return go("/giris?tur=firma");
  if (pathname.startsWith("/toptanci") && !has) return go("/giris?tur=toptanci");
  return NextResponse.next();
}

export const config = { matcher: ["/firma/:path*", "/toptanci/:path*", "/admin/:path*"] };
