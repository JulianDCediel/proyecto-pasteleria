import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Kardex: movimientos de un insumo (compra, venta, devolución, ajuste).
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const movimientos = await api("/inventario/movimientos", {
      query: {
        insumo_id: p.get("insumo_id") || undefined,
        sucursal_id: p.get("sucursal_id") || undefined,
        tipo: p.get("tipo") || undefined,
        limit: "100",
      },
    });
    return NextResponse.json({ movimientos });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
