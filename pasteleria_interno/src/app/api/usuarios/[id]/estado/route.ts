import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Activa o desactiva un usuario. Body: { activo: boolean }.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { activo?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const accion = body.activo ? "reactivar" : "desactivar";
  try {
    const usuario = await api(`/auth/usuarios/${params.id}/${accion}`, { method: "POST" });
    return NextResponse.json({ usuario });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
