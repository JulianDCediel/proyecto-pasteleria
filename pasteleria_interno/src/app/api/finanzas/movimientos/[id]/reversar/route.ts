import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Anula un movimiento (solo CEO en el backend): no lo borra, deja el contra-asiento.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { motivo?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.motivo || body.motivo.trim().length < 3) {
    return NextResponse.json({ error: "Anota el motivo de la anulación" }, { status: 400 });
  }
  try {
    const movimiento = await api(`/finanzas/movimientos/${params.id}/reversar`, { method: "POST", body });
    return NextResponse.json({ movimiento });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
