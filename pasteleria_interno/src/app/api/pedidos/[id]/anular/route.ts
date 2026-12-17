import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Anula un pedido (ej. rechazar una transferencia que no cuadra). Requiere motivo.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let motivo = "";
  try {
    motivo = (await req.json())?.motivo || "";
  } catch {
    /* sin cuerpo */
  }
  if (motivo.trim().length < 3) {
    return NextResponse.json({ error: "Indica el motivo de la anulación" }, { status: 400 });
  }
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}/anular`, {
      method: "POST",
      body: { motivo: motivo.trim() },
    });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
