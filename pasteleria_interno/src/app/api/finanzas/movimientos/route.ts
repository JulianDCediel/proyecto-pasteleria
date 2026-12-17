import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista el historial de movimientos (con filtros) o registra un movimiento manual (gasto/ingreso).
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const movimientos = await api("/finanzas/historial", {
      query: {
        tipo: p.get("tipo") || undefined,
        categoria: p.get("categoria") || undefined,
        sucursal_id: p.get("sucursal_id") || undefined,
        desde: p.get("desde") || undefined,
        hasta: p.get("hasta") || undefined,
        incluir_anuladas: p.get("incluir_anuladas") || undefined,
        limit: "100",
      },
    });
    return NextResponse.json({ movimientos });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const movimiento = await api("/finanzas/movimientos", { method: "POST", body });
    return NextResponse.json({ movimiento });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
