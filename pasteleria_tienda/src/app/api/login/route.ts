import { NextRequest, NextResponse } from "next/server";
import { iniciarSesion, ErrorApi } from "@/lib/gateway";

// Inicia sesión del cliente y guarda la cookie BFF.
export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.email || !body.password) {
    return NextResponse.json({ error: "Correo y contraseña son obligatorios" }, { status: 400 });
  }
  try {
    const sesion = await iniciarSesion(body.email, body.password);
    return NextResponse.json({ usuario: { nombre: sesion.usuario.nombre, email: sesion.usuario.email } });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 401 });
  }
}
