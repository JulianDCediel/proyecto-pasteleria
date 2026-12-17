import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Mis pedidos (del cliente autenticado). Endpoint dedicado que filtra por el token.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const pedidos = await api("/ventas/mis-pedidos", {
      query: { limit: p.get("limit") || "50" },
    });
    return NextResponse.json({ pedidos });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Crear un pedido web (checkout). El cliente paga el 100% (QR). El backend lo deja PENDIENTE_PAGO_QR.
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    // El backend toma el cliente del token; forzamos origen ECOMMERCE.
    const pedido = await api("/ventas/pedidos", {
      method: "POST",
      body: { ...(body as object), origen: "ECOMMERCE" },
    });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
