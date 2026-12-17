import { NextResponse } from "next/server";
import { cerrarSesionBackend } from "@/lib/gateway";

// Cierra la sesión: revoca el refresh token en el backend y borra la cookie.
export async function POST() {
  await cerrarSesionBackend();
  return NextResponse.json({ ok: true });
}
