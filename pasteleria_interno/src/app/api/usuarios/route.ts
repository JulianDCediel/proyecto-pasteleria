import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Lista el personal (con filtros) o da de alta un usuario nuevo.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  try {
    const usuarios = await api("/auth/usuarios", {
      query: {
        q: p.get("q") || undefined,
        rol: p.get("rol") || undefined,
        activo: p.get("activo") || undefined,
        limit: "100",
      },
    });
    return NextResponse.json({ usuarios });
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
    const usuario = await api("/auth/usuarios", { method: "POST", body });
    return NextResponse.json({ usuario });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
