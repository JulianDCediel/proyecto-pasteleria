import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Registra un abono adicional a un pedido (confirmar-pago). No puede superar el saldo pendiente.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { monto?: number; metodo_pago?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.monto || body.monto <= 0 || !body.metodo_pago) {
    return NextResponse.json({ error: "Indica el monto y el método de pago" }, { status: 400 });
  }
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}/confirmar-pago`, {
      method: "POST",
      body: { monto: body.monto, metodo_pago: body.metodo_pago },
    });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
