import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista completa de sucursales (admin) o crea una nueva.
export async function GET() {
  try {
    const sucursales = await api("/rrhh/sucursales");
    return NextResponse.json({ sucursales });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const sucursal = await api("/rrhh/sucursales", { method: "POST", body });
    return NextResponse.json({ sucursal });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
