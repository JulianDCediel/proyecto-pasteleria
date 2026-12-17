import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Sube una imagen al producto. Recibe multipart/form-data con el campo "file" y lo reenvía al gateway.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let entrada: FormData;
  try {
    entrada = await req.formData();
  } catch {
    return NextResponse.json({ error: "No se recibió la imagen" }, { status: 400 });
  }
  const archivo = entrada.get("file");
  if (!(archivo instanceof File)) {
    return NextResponse.json({ error: "Falta la imagen" }, { status: 400 });
  }
  // Reconstruimos el FormData para enviarlo al backend con el nombre de campo que espera ("file").
  const salida = new FormData();
  salida.append("file", archivo, archivo.name);
  try {
    const producto = await api(`/inventario/productos/${params.id}/imagen`, { method: "POST", form: salida });
    return NextResponse.json({ producto });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
