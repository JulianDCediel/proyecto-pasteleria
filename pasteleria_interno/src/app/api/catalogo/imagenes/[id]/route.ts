import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Elimina una imagen de producto.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await api(`/inventario/imagenes/${params.id}`, { method: "DELETE" });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
