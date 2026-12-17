import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

interface SucursalPublica {
  id: number;
  nombre: string;
  ciudad?: string | null;
}

// Sucursales abiertas, para que el CEO/GERENTE elija en cuál registra la venta del POS.
export async function GET() {
  try {
    const sucursales = await api<SucursalPublica[]>("/rrhh/sucursales-publicas");
    return NextResponse.json({ sucursales });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
