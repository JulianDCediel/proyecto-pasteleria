import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Configuración (marca) de la tienda web. La lectura es pública en el backend; guardar exige CEO/GERENTE.
export async function GET() {
  try {
    const config = await api("/catalogo/configuracion");
    return NextResponse.json({ config });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

export async function PUT(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const config = await api("/catalogo/configuracion", { method: "PUT", body });
    return NextResponse.json({ config });
  } catch (e) {
    const err = e as ErrorApi;
    // FastAPI devuelve los errores de validación como lista en "detail"
    const cuerpo = err.cuerpo as { detail?: { msg?: string }[] } | undefined;
    const detalle = Array.isArray(cuerpo?.detail) ? cuerpo!.detail.map((d) => d.msg).join(". ") : err.detalle;
    return NextResponse.json({ error: detalle }, { status: err.status || 502 });
  }
}
