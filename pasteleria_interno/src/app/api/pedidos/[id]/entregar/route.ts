import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Entrega el pedido. Si queda saldo, lo cobra con el método indicado y emite la factura.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let metodo = "EFECTIVO";
  try {
    const body = await req.json();
    if (body?.metodo_pago_final) metodo = String(body.metodo_pago_final);
  } catch {
    /* sin cuerpo: entrega sin saldo, método por defecto */
  }
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}/entregar`, {
      method: "POST",
      query: { metodo_pago_final: metodo },
    });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
