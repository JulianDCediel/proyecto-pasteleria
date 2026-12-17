import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Reportes de ventas: resumen, top productos y ventas por día, en una sola llamada.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const query = {
    desde: p.get("desde") || undefined,
    hasta: p.get("hasta") || undefined,
    id_sucursal: p.get("id_sucursal") || undefined,
  };
  try {
    const [resumen, topProductos, porDia] = await Promise.all([
      api("/ventas/reportes/resumen", { query }),
      api("/ventas/reportes/top-productos", { query: { ...query, limite: "10" } }),
      api("/ventas/reportes/por-dia", { query }),
    ]);
    return NextResponse.json({ resumen, topProductos, porDia });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
