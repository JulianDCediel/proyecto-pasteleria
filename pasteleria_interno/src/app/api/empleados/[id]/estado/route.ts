import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Retira (conservando historial) o reactiva un empleado. Body: { activo: boolean, motivo?: string }.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let body: { activo?: boolean; motivo?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    if (body.activo) {
      const empleado = await api(`/rrhh/empleados/${params.id}/reactivar`, { method: "POST" });
      return NextResponse.json({ empleado });
    }
    if (!body.motivo || body.motivo.trim().length < 3) {
      return NextResponse.json({ error: "Indica el motivo del retiro" }, { status: 400 });
    }
    const empleado = await api(`/rrhh/empleados/${params.id}/retirar`, {
      method: "POST",
      body: { motivo: body.motivo.trim() },
    });
    return NextResponse.json({ empleado });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
