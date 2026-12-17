import { NextRequest, NextResponse } from "next/server";
import { apiPublico, ErrorApi } from "@/lib/gateway";

// Catálogo público con búsqueda, categoría, orden y paginación.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const [data, categorias] = await Promise.all([
      apiPublico<{ items: unknown[]; total: number }>("/catalogo/productos", {
        query: {
          q: p.get("q") || undefined,
          categoria: p.get("categoria") || undefined,
          orden: p.get("orden") || "recientes",
          skip: p.get("skip") || "0",
          limit: p.get("limit") || "24",
        },
      }),
      apiPublico("/catalogo/categorias").catch(() => []),
    ]);
    return NextResponse.json({ items: data.items, total: data.total, categorias });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
