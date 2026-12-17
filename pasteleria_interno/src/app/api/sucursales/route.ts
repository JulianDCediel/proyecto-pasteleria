import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Sucursales (vista pública: id, nombre, ciudad). Suficiente para los selectores del panel.
export async function GET() {
  try {
    const sucursales = await api("/rrhh/sucursales-publicas");
    return NextResponse.json({ sucursales });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
