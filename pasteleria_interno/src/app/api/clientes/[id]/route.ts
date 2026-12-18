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

// El personal corrige los datos del cliente (nombre, teléfono, dirección, ciudad, cumpleaños, promociones).
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const datos = await req.json();
    const perfil = await api(`/clientes/perfiles/${params.id}`, { method: "PUT", body: datos });
    return NextResponse.json({ perfil });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Elimina los datos personales del cliente (solo CEO/GERENTE). Sus pedidos y facturas se conservan.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const r = await api(`/clientes/perfiles/${params.id}`, { method: "DELETE" });
    return NextResponse.json(r);
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
