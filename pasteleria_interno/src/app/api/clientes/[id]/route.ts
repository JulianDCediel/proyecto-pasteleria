import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Perfil del cliente y su historial de puntos (en paralelo).
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const [perfil, puntos] = await Promise.all([
      api(`/clientes/perfiles/${params.id}`),
      api(`/clientes/perfiles/${params.id}/puntos`, { query: { limit: 50 } }).catch(() => []),
    ]);
    return NextResponse.json({ perfil, puntos });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
