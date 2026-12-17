import { NextRequest, NextResponse } from "next/server";
import { apiPublico, ErrorApi } from "@/lib/gateway";

// Solicita el enlace de recuperación. El backend siempre responde igual exista o no el correo.
export async function POST(req: NextRequest) {
  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.email) {
    return NextResponse.json({ error: "Indica tu correo" }, { status: 400 });
  }
  try {
    await apiPublico("/auth/recuperar-password", { method: "POST", body: { email: body.email.trim() } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
