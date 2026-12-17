import { NextRequest, NextResponse } from "next/server";

/**
 * Guard de rutas. Comprobación ligera: solo mira si existe la cookie de sesión para decidir
 * entre /login y el panel. La validación real (firma, rol, token) ocurre en el servidor con lib/sesion.
 * Las páginas internas vuelven a verificar permisos antes de llamar al backend.
 */
const PUBLICAS = ["/login"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const tieneSesion = req.cookies.has("pasteleria_sesion");
  const esPublica = PUBLICAS.some((p) => pathname === p || pathname.startsWith(p + "/"));

  if (!tieneSesion && !esPublica) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("volver", pathname);
    return NextResponse.redirect(url);
  }
  if (tieneSesion && pathname === "/login") {
    const url = req.nextUrl.clone();
    url.pathname = "/panel";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Protege todo menos los estáticos de Next y los endpoints internos de /api (que validan por su cuenta).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"],
};
