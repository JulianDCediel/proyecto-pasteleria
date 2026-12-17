import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Historial de turnos. El backend limita a los propios cuando el rol es VENDEDOR.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const turnos = await api("/ventas/caja/turnos", {
      query: {
        estado: p.get("estado") || undefined,
        id_sucursal: p.get("id_sucursal") || undefined,
        limit: p.get("limit") || "20",
      },
    });
    return NextResponse.json({ turnos });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
