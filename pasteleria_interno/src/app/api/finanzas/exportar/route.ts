import { NextRequest, NextResponse } from "next/server";
import { apiRaw, ErrorApi } from "@/lib/gateway";

// Descarga el CSV de movimientos (pasa el binario tal cual desde el backend).
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const r = await apiRaw("/finanzas/exportar.csv", {
      query: {
        tipo: p.get("tipo") || undefined,
        categoria: p.get("categoria") || undefined,
        sucursal_id: p.get("sucursal_id") || undefined,
        desde: p.get("desde") || undefined,
        hasta: p.get("hasta") || undefined,
        incluir_anuladas: p.get("incluir_anuladas") || undefined,
      },
    });
    const contenido = await r.arrayBuffer();
    return new NextResponse(contenido, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=movimientos.csv",
      },
    });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
