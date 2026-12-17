import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Detalle de un producto (con presentaciones y recetas).
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const producto = await api(`/inventario/productos/${params.id}`);
    return NextResponse.json({ producto });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Edita nombre, descripción, categoría o activa/desactiva el producto.
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const producto = await api(`/inventario/productos/${params.id}`, { method: "PUT", body });
    return NextResponse.json({ producto });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
