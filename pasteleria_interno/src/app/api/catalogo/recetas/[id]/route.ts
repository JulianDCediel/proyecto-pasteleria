import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Cambia la cantidad de un insumo en la receta.
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { cantidad_requerida?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.cantidad_requerida || body.cantidad_requerida <= 0) {
    return NextResponse.json({ error: "Indica una cantidad válida" }, { status: 400 });
  }
  try {
    const item = await api(`/inventario/recetas/${params.id}`, { method: "PUT", body });
    return NextResponse.json({ item });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Quita un insumo de la receta.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await api(`/inventario/recetas/${params.id}`, { method: "DELETE" });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
