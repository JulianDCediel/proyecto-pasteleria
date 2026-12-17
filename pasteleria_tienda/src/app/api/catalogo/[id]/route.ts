import { NextRequest, NextResponse } from "next/server";
import { apiPublico, ErrorApi } from "@/lib/gateway";

// Detalle de un producto + resumen de reseñas.
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const [producto, resenas] = await Promise.all([
      apiPublico(`/catalogo/productos/${params.id}`),
      apiPublico(`/catalogo/productos/${params.id}/resenas?limit=10`).catch(() => []),
    ]);
    return NextResponse.json({ producto, resenas });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
