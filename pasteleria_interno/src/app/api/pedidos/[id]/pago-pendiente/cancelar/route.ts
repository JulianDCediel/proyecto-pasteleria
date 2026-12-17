import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Quita una transferencia solicitada (Factus Pay) que el cliente ya no va a pagar.
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}/pago-pendiente/cancelar`, { method: "POST" });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
