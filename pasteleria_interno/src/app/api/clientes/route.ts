import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Directorio de clientes con búsqueda, filtro por nivel y paginación.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const clientes = await api("/clientes/directorio", {
      query: { q: p.get("q") || undefined, nivel: p.get("nivel") || undefined, limit: "50" },
    });
    return NextResponse.json({ clientes });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
