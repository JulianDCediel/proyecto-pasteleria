import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Pregunta a Factus Pay si ya llegó el pago pendiente del pedido (el backend también lo revisa solo cada minuto).
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}/verificar-pago`, { method: "POST" });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
