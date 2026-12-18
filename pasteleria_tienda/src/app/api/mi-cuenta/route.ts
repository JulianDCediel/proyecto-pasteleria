import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

// Datos del cliente: nombre (auth) + contacto y fidelización (clientes), combinados.
export async function GET() {
  try {
    const [cuenta, perfil] = await Promise.all([
      api<{ id: string; email: string; nombre?: string | null; telefono?: string | null; numero_documento?: string | null }>("/auth/me"),
      api("/clientes/mi-perfil").catch(() => null),
    ]);
    return NextResponse.json({ cuenta, perfil });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}

// Guarda cambios: nombre/teléfono en auth; dirección, ciudad, nacimiento y promociones en clientes.
export async function PUT(req: NextRequest) {
  let body: {
    nombre?: string;
    telefono?: string;
    tipo_documento?: string;
    numero_documento?: string;
    direccion_envio_principal?: string;
    ciudad?: string;
    fecha_nacimiento?: string;
    recibir_promociones_whatsapp?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    // 1) Cuenta (auth): nombre y teléfono.
    await api("/auth/me", {
      method: "PUT",
      body: {
        nombre: body.nombre ?? null,
        telefono: body.telefono ?? null,
        // Documento para la factura electrónica (vacío lo borra)
        ...(body.numero_documento !== undefined
          ? { numero_documento: body.numero_documento, ...(body.numero_documento ? { tipo_documento: body.tipo_documento || "CC" } : {}) }
          : {}),
      },
    });
    // 2) Perfil (clientes): contacto y preferencias.
    const perfil = await api("/clientes/mi-perfil", {
      method: "PUT",
      body: {
        nombre: body.nombre ?? null,
        telefono: body.telefono ?? null,
        ...(body.numero_documento !== undefined
          ? { numero_documento: body.numero_documento, ...(body.numero_documento ? { tipo_documento: body.tipo_documento || "CC" } : {}) }
          : {}),
        direccion_envio_principal: body.direccion_envio_principal ?? null,
        ciudad: body.ciudad ?? null,
        fecha_nacimiento: body.fecha_nacimiento || null,
        recibir_promociones_whatsapp: body.recibir_promociones_whatsapp ?? undefined,
      },
    });
    return NextResponse.json({ perfil });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
