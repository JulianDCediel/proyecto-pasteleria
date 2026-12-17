import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Registra la compra (entrada de stock) de un insumo en una sucursal.
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { sucursal_id?: number; cantidad_comprada?: number; nota?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.sucursal_id || !body.cantidad_comprada || body.cantidad_comprada <= 0) {
    return NextResponse.json({ error: "Indica la sucursal y la cantidad" }, { status: 400 });
  }
  try {
    const insumo = await api(`/inventario/insumos/${params.id}/comprar`, { method: "PUT", body });
    return NextResponse.json({ insumo });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
