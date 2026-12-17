import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Descarga la factura (PDF) de un pedido. El backend la trae de Factus en base64; aquí se devuelve como archivo.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const data = await api<{ archivo_base64?: string; file_name?: string }>(
      `/ventas/pedidos/${params.id}/factura`,
      { query: { formato: "pdf" } }
    );
    if (!data.archivo_base64) {
      return NextResponse.json({ error: "La factura aún no está disponible" }, { status: 404 });
    }
    const bytes = Buffer.from(data.archivo_base64, "base64");
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${data.file_name || `factura-${params.id}`}.pdf"`,
      },
    });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
