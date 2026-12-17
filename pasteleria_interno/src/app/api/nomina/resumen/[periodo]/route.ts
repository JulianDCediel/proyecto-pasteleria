import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Costo total de la nómina de un periodo (AAAA-MM).
export async function GET(_req: NextRequest, { params }: { params: { periodo: string } }) {
  try {
    const resumen = await api(`/rrhh/pagos/resumen/${params.periodo}`);
    return NextResponse.json({ resumen });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
