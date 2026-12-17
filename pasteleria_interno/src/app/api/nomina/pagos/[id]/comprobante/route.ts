import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Descarga el comprobante de nómina (PDF o XML). El backend lo entrega en Base64; aquí lo decodificamos.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const formato = req.nextUrl.searchParams.get("formato") === "xml" ? "xml" : "pdf";
  try {
    const data = await api<{ archivo_base64?: string; file_name?: string }>(
      `/rrhh/pagos/${params.id}/comprobante`,
      { query: { formato } },
    );
    if (!data.archivo_base64) {
      return NextResponse.json({ error: "El comprobante no está disponible" }, { status: 404 });
    }
    const binario = Buffer.from(data.archivo_base64, "base64");
    const nombre = data.file_name || `nomina_${params.id}.${formato}`;
    return new NextResponse(binario, {
      headers: {
        "Content-Type": formato === "pdf" ? "application/pdf" : "application/xml",
        "Content-Disposition": `attachment; filename="${nombre}"`,
      },
    });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
