import { NextResponse } from "next/server";
import { leerSesion } from "@/lib/sesion";

// Estado de sesión para el header del cliente (sin exponer tokens).
export async function GET() {
  const s = leerSesion();
  if (!s) return NextResponse.json({ autenticado: false });
  return NextResponse.json({
    autenticado: true,
    usuario: { nombre: s.usuario.nombre, email: s.usuario.email },
  });
}
