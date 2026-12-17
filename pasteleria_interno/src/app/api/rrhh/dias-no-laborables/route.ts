import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista los días cerrados (festivos/cierres) en un rango, o agrega uno.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const dias = await api("/rrhh/dias-no-laborables", {
      query: {
        desde: p.get("desde") || undefined,
        hasta: p.get("hasta") || undefined,
        sucursal_id: p.get("sucursal_id") || undefined,
      },
    });
    return NextResponse.json({ dias });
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
    const dia = await api("/rrhh/dias-no-laborables", { method: "POST", body });
    return NextResponse.json({ dia });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
