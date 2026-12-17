import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Plan de producción: qué preparar por día y los insumos que consume.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const plan = await api("/ventas/produccion/plan", {
      query: {
        desde: p.get("desde") || undefined,
        hasta: p.get("hasta") || undefined,
        id_sucursal: p.get("id_sucursal") || undefined,
      },
    });
    return NextResponse.json({ plan });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
