import { NextResponse } from "next/server";
import { cerrarSesionBackend } from "@/lib/gateway";

// Cierra la sesión del cliente (revoca el refresh token y borra la cookie).
export async function POST() {
  await cerrarSesionBackend();
  return NextResponse.json({ ok: true });
}
