import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Tablero de cocina agrupado por entrega (atrasados, hoy, mañana, próximos, sin fecha).
export async function GET() {
  try {
    const tablero = await api("/ventas/cocina/tablero");
    return NextResponse.json(tablero);
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
