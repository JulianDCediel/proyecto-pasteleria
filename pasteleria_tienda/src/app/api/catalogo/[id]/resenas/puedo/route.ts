import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";
import { leerSesion } from "@/lib/sesion";

// ¿El cliente con sesión puede calificar este producto? (lo compró y recibió, y no lo ha calificado aún)
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  if (!leerSesion()) return NextResponse.json({ puede: false, motivo: "sin_sesion" });
  try {
    const r = await api<{ puede: boolean; motivo: string | null }>(`/catalogo/productos/${params.id}/resenas/puedo`);
    return NextResponse.json(r);
  } catch (e) {
    const err = e as ErrorApi;
    if (err.status === 401) return NextResponse.json({ puede: false, motivo: "sin_sesion" });
    return NextResponse.json({ puede: false, motivo: "error", error: err.detalle }, { status: err.status || 502 });
  }
}
