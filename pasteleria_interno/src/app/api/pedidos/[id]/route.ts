import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Detalle completo de un pedido (incluye pagos e historial de estados).
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}`);
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
