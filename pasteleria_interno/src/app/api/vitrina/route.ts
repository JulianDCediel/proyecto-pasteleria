import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Unidades en vitrina (productos ya hechos) de una sucursal. Vendedor/pastelera: el backend fuerza la suya.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const vitrina = await api("/inventario/vitrina", {
      query: { sucursal_id: p.get("sucursal_id") || undefined, solo_con_stock: p.get("solo_con_stock") || undefined },
    });
    return NextResponse.json({ vitrina });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
