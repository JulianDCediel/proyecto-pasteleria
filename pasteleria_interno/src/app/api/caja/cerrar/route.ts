import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Cierra el turno: compara el efectivo contado con el esperado y guarda la diferencia (arqueo).
export async function POST(req: NextRequest) {
  let body: { efectivo_contado?: number; notas?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (body.efectivo_contado == null || body.efectivo_contado < 0) {
    return NextResponse.json({ error: "Indica el efectivo contado" }, { status: 400 });
  }
  try {
    const cierre = await api("/ventas/caja/cerrar", {
      method: "POST",
      body: { efectivo_contado: body.efectivo_contado, notas: body.notas ?? null },
    });
    return NextResponse.json({ cierre });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
