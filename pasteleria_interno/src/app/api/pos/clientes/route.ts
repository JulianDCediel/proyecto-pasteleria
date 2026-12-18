import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Buscar clientes para el POS (por nombre, correo o teléfono).
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  if (q.length < 3) return NextResponse.json({ clientes: [] });
  try {
    const clientes = await api("/auth/clientes/buscar", { query: { q, limit: 10 } });
    return NextResponse.json({ clientes });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Cliente express: registra o actualiza un cliente rápido desde el mostrador.
export async function POST(req: NextRequest) {
  let datos: { email?: string; telefono?: string; nombre?: string; tipo_documento?: string; numero_documento?: string | null };
  try {
    datos = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!datos.email || !datos.telefono || !datos.nombre) {
    return NextResponse.json({ error: "Nombre, correo y teléfono son obligatorios" }, { status: 400 });
  }
  try {
    const cliente = await api("/auth/cliente-express", { method: "POST", body: datos });
    return NextResponse.json({ cliente });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
