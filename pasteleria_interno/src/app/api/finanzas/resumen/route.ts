import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Resumen financiero (ingresos, egresos, balance) y reportes por categoría/sucursal en una sola llamada.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const query = {
    desde: p.get("desde") || undefined,
    hasta: p.get("hasta") || undefined,
    sucursal_id: p.get("sucursal_id") || undefined,
  };
  try {
    const [resumen, porCategoria, porSucursal] = await Promise.all([
      api("/finanzas/resumen", { query }),
      api("/finanzas/reportes/por-categoria", { query }),
      api("/finanzas/reportes/por-sucursal", { query: { desde: query.desde, hasta: query.hasta } }),
    ]);
    return NextResponse.json({ resumen, porCategoria, porSucursal });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
