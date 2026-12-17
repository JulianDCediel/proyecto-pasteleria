import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista empleados (con filtros) o crea un perfil de empleado enlazado a un usuario (user_id como query).
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const empleados = await api("/rrhh/empleados", {
      query: {
        q: p.get("q") || undefined,
        id_sucursal: p.get("id_sucursal") || undefined,
        activo: p.get("activo") || undefined,
        limit: "100",
      },
    });
    return NextResponse.json({ empleados });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

export async function POST(req: NextRequest) {
  let body: { user_id?: string } & Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { user_id, ...empleado } = body;
  if (!user_id) {
    return NextResponse.json({ error: "Falta el usuario a enlazar" }, { status: 400 });
  }
  try {
    // El backend recibe user_id como query y el resto en el cuerpo.
    const creado = await api("/rrhh/empleados", { method: "POST", body: empleado, query: { user_id } });
    return NextResponse.json({ empleado: creado });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
