import { NextRequest, NextResponse } from "next/server";
import { apiPublico, ErrorApi } from "@/lib/gateway";

// Define la nueva contraseña con el token recibido por correo.
export async function POST(req: NextRequest) {
  let body: { token?: string; password_nueva?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.token || !body.password_nueva) {
    return NextResponse.json({ error: "Falta el enlace o la contraseña" }, { status: 400 });
  }
  try {
    await apiPublico("/auth/resetear-password", {
      method: "POST",
      body: { token: body.token, password_nueva: body.password_nueva },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 400 });
  }
}
