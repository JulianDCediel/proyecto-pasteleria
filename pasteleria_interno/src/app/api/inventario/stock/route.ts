import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Stock por insumo y sucursal. bajo_minimo=true muestra solo lo que está por agotarse.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const stock = await api("/inventario/stock", {
      query: {
        sucursal_id: p.get("sucursal_id") || undefined,
        bajo_minimo: p.get("bajo_minimo") || undefined,
        limit: "200",
      },
    });
    return NextResponse.json({ stock });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
