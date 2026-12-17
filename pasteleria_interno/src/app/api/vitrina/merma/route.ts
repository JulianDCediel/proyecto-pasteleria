import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Registrar merma: unidades de vitrina que se dañaron o no se vendieron.
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const r = await api("/inventario/vitrina/merma", { method: "POST", body });
    return NextResponse.json(r);
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
