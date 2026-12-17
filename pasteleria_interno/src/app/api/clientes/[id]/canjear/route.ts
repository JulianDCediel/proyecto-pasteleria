import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Canjea puntos del cliente por un premio (queda anotado qué premio fue).
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { puntos?: number; nota?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.puntos || body.puntos <= 0 || !body.nota) {
    return NextResponse.json({ error: "Indica los puntos y el premio" }, { status: 400 });
  }
  try {
    const movimiento = await api(`/clientes/perfiles/${params.id}/puntos/canjear`, { method: "POST", body });
    return NextResponse.json({ movimiento });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
