import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Detalle de un empleado (incluye sus pagos de nómina).
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const empleado = await api(`/rrhh/empleados/${params.id}`);
    return NextResponse.json({ empleado });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Edita un empleado.
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const empleado = await api(`/rrhh/empleados/${params.id}`, { method: "PUT", body });
    return NextResponse.json({ empleado });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
