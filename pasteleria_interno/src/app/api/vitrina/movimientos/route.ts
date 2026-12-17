import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Últimos movimientos de vitrina (producción, ventas, mermas, devoluciones).
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const movimientos = await api("/inventario/vitrina/movimientos", {
      query: { sucursal_id: p.get("sucursal_id") || undefined, limit: p.get("limit") || "40" },
    });
    return NextResponse.json({ movimientos });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
