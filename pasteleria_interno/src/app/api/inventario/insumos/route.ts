import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista o crea insumos.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const insumos = await api("/inventario/insumos", {
      query: { q: p.get("q") || undefined, solo_activos: p.get("solo_activos") || undefined, limit: "100" },
    });
    return NextResponse.json({ insumos });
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
    const insumo = await api("/inventario/insumos", { method: "POST", body });
    return NextResponse.json({ insumo });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
