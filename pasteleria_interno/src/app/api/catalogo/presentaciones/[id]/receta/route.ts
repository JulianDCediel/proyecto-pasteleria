import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Agrega un insumo a la receta de una presentación: { insumo_id, cantidad_requerida }.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { insumo_id?: number; cantidad_requerida?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.insumo_id || !body.cantidad_requerida || body.cantidad_requerida <= 0) {
    return NextResponse.json({ error: "Elige el insumo y la cantidad que consume" }, { status: 400 });
  }
  try {
    const item = await api(`/inventario/presentaciones/${params.id}/receta`, { method: "POST", body });
    return NextResponse.json({ item });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
