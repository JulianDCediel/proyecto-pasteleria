import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Ajuste manual de puntos (positivo suma, negativo resta). Solo CEO/GERENTE en el backend.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { puntos?: number; nota?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.puntos || !body.nota) {
    return NextResponse.json({ error: "Indica los puntos y el motivo" }, { status: 400 });
  }
  try {
    const movimiento = await api(`/clientes/perfiles/${params.id}/puntos/ajuste`, { method: "POST", body });
    return NextResponse.json({ movimiento });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
