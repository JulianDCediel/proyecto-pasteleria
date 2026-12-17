import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Reintenta el comprobante DIAN y el egreso en finanzas de un pago incompleto.
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const pago = await api(`/rrhh/pagos/${params.id}/reintentar`, { method: "POST" });
    return NextResponse.json({ pago });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
