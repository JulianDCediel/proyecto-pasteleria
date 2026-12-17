import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Abre el turno de caja con la base de efectivo.
export async function POST(req: NextRequest) {
  let body: { base_inicial?: number; id_sucursal?: number | null; notas?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (body.base_inicial == null || body.base_inicial < 0) {
    return NextResponse.json({ error: "Indica la base de efectivo" }, { status: 400 });
  }
  try {
    const turno = await api("/ventas/caja/abrir", {
      method: "POST",
      body: { base_inicial: body.base_inicial, id_sucursal: body.id_sucursal ?? null, notas: body.notas ?? null },
    });
    return NextResponse.json({ turno });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
