import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Agrega una presentación (nombre, precio, IVA) a un producto.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const presentacion = await api(`/inventario/productos/${params.id}/presentaciones`, { method: "POST", body });
    return NextResponse.json({ presentacion });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
