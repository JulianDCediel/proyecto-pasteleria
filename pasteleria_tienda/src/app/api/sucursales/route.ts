import { NextResponse } from "next/server";
import { apiPublico, ErrorApi } from "@/lib/gateway";

// Sucursales abiertas donde se puede recoger un pedido (vista pública).
export async function GET() {
  try {
    const sucursales = await apiPublico("/rrhh/sucursales-publicas");
    return NextResponse.json({ sucursales });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
