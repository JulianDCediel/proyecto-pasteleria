import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// SOLO PRUEBAS: marca como pagado el pedido web del cliente (sin pasarela real).
// El backend solo lo permite si PAGO_SIMULADO_ACTIVO=true; si no, responde 404.
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}/simular-pago`, { method: "POST" });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    const detalle = err.status === 404 ? "La simulación de pago no está activada en el servidor." : err.detalle;
    return NextResponse.json({ error: detalle }, { status: err.status || 502 });
  }
}
