import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Edita el precio, nombre, IVA o activa/desactiva una presentación.
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const presentacion = await api(`/inventario/presentaciones/${params.id}`, { method: "PUT", body });
    return NextResponse.json({ presentacion });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Elimina una presentación.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await api(`/inventario/presentaciones/${params.id}`, { method: "DELETE" });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
