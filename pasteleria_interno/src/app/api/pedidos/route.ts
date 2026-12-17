import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista paginada de pedidos. El backend ya filtra por sucursal según el rol del token.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const query: Record<string, string | number | undefined> = {
    estado_pago: p.get("estado_pago") || undefined,
    estado_logistico: p.get("estado_logistico") || undefined,
    estado_preparacion: p.get("estado_preparacion") || undefined,
    origen: p.get("origen") || undefined,
    desde: p.get("desde") || undefined,
    hasta: p.get("hasta") || undefined,
    incluir_anulados: p.get("incluir_anulados") || "false",
    skip: p.get("skip") || "0",
    limit: p.get("limit") || "40",
  };
  try {
    const data = await api("/ventas/pedidos", { query });
    return NextResponse.json(data);
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
