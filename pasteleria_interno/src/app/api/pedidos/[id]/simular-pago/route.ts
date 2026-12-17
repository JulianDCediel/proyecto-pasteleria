import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// SOLO PRUEBAS: confirma el pago pendiente (transferencia / Factus Pay) como si la pasarela hubiera avisado.
// Cuando Factus Pay esté conectado, el pago se confirmará solo y este botón desaparece (el backend responde 404).
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}/simular-pago`, { method: "POST" });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
