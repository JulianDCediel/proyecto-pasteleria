import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Emite la factura electrónica de un pedido pagado que no la tenía (no se pidió o quedó con error).
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    await api(`/ventas/pedidos/${params.id}/factura/reintentar`, { method: "POST" });
    const pedido = await api(`/ventas/pedidos/${params.id}`);
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
