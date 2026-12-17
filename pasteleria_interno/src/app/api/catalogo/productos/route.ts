import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista de productos del inventario (incluye activos e inactivos, con sus presentaciones).
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const productos = await api("/inventario/productos", {
      query: { q: p.get("q") || undefined, categoria: p.get("categoria") || undefined, limit: "100" },
    });
    return NextResponse.json({ productos });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Crea un producto con sus presentaciones iniciales.
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const producto = await api("/inventario/productos", { method: "POST", body });
    return NextResponse.json({ producto });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
