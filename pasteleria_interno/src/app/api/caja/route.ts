import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Turno de caja abierto del usuario, con lo vendido hasta ahora. 404 si no tiene caja abierta.
export async function GET() {
  try {
    const resumen = await api("/ventas/caja/actual");
    return NextResponse.json({ turno: resumen });
  } catch (e) {
    const err = e as ErrorApi;
    if (err.status === 404) return NextResponse.json({ turno: null });
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
