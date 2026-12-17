import { NextRequest, NextResponse } from "next/server";
import { api, apiPublico, ErrorApi } from "@/lib/gateway";
import { leerSesion } from "@/lib/sesion";

// Reseñas de un producto: lista paginada + resumen (público) y crear una reseña (cliente con sesión).
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const p = req.nextUrl.searchParams;
  try {
    const [resenas, resumen] = await Promise.all([
      apiPublico(`/catalogo/productos/${params.id}/resenas`, {
        query: { skip: p.get("skip") || "0", limit: p.get("limit") || "10" },
      }),
      apiPublico(`/catalogo/productos/${params.id}/resenas/resumen`),
    ]);
    return NextResponse.json({ resenas, resumen });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const sesion = leerSesion();
  if (!sesion) return NextResponse.json({ error: "Inicia sesión para dejar tu reseña" }, { status: 401 });

  let body: { calificacion?: number; comentario?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const calificacion = Number(body.calificacion);
  if (!Number.isInteger(calificacion) || calificacion < 1 || calificacion > 5) {
    return NextResponse.json({ error: "Elige de 1 a 5 estrellas" }, { status: 400 });
  }
  const comentario = (body.comentario || "").trim().slice(0, 500) || null;
  // El nombre se toma de la sesión (no del navegador). El backend además fija el cliente_id desde el token.
  const nombre = sesion.usuario.nombre || sesion.usuario.email.split("@")[0];

  try {
    const r = await api(`/catalogo/productos/${params.id}/resenas`, {
      method: "POST",
      body: { cliente_id: sesion.usuario.id, nombre_cliente: nombre, calificacion, comentario },
    });
    return NextResponse.json(r);
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
