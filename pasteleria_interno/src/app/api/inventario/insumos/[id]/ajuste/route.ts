import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Ajuste por conteo físico: fija la cantidad real de un insumo en una sucursal.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { sucursal_id?: number; cantidad_real?: number; nota?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.sucursal_id || body.cantidad_real == null || body.cantidad_real < 0) {
    return NextResponse.json({ error: "Indica la sucursal y la cantidad real" }, { status: 400 });
  }
  try {
    const insumo = await api(`/inventario/insumos/${params.id}/ajuste`, { method: "POST", body });
    return NextResponse.json({ insumo });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
