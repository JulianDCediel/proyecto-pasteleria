import { NextRequest, NextResponse } from "next/server";
import { apiPublico, ErrorApi } from "@/lib/gateway";

// Reglas de pedido web + calendario de la sucursal (días/horario de atención y fechas cerradas).
export async function GET(_req: NextRequest, { params }: { params: { sucursal: string } }) {
  try {
    const [reglas, calendario] = await Promise.all([
      apiPublico("/ventas/reglas-pedido-web"),
      apiPublico(`/rrhh/sucursales-publicas/${params.sucursal}/calendario`),
    ]);
    return NextResponse.json({ reglas, calendario });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
