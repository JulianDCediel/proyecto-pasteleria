import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Cambia el estado de preparación de un pedido (EN_PREPARACION o LISTO).
// Al pasar a LISTO, el backend avisa al cliente por WhatsApp.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let estado: string;
  try {
    estado = (await req.json())?.estado;
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!["EN_PREPARACION", "LISTO"].includes(estado)) {
    return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
  }
  try {
    const pedido = await api(`/ventas/pedidos/${params.id}/preparacion`, {
      method: "PUT",
      body: { estado },
    });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
