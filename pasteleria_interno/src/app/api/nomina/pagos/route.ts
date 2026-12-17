import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista pagos de nómina (filtros) o registra un pago nuevo.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const pagos = await api("/rrhh/pagos", {
      query: {
        empleado_id: p.get("empleado_id") || undefined,
        periodo: p.get("periodo") || undefined,
        estado_dian: p.get("estado_dian") || undefined,
        limit: "200",
      },
    });
    return NextResponse.json({ pagos });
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
    const pago = await api("/rrhh/pagos", { method: "POST", body });
    return NextResponse.json({ pago });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
