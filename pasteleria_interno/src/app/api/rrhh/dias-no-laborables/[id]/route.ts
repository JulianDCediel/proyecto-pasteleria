import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Elimina un día no laborable.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await api(`/rrhh/dias-no-laborables/${params.id}`, { method: "DELETE" });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
