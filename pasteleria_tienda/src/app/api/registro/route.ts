import { NextRequest, NextResponse } from "next/server";
import { registrar, iniciarSesion, ErrorApi } from "@/lib/gateway";

// Registro público (crea CLIENTE). Si el correo ya existía como cuenta de tienda física,
// el backend responde 202 y envía un enlace de verificación en vez de crear la cuenta.
export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string; nombre?: string; telefono?: string; tipo_documento?: string; numero_documento?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!body.email || !body.password) {
    return NextResponse.json({ error: "Correo y contraseña son obligatorios" }, { status: 400 });
  }
  try {
    const { status, cuerpo } = await registrar({
      email: body.email,
      password: body.password,
      nombre: body.nombre,
      telefono: body.telefono,
      tipo_documento: body.numero_documento ? body.tipo_documento : undefined,
      numero_documento: body.numero_documento || undefined,
    });
    if (status === 202) {
      // Cuenta por verificar: no se inicia sesión, se avisa al usuario.
      return NextResponse.json({ verificacion: true, mensaje: cuerpo?.message || "Revisa tu correo para activar la cuenta." });
    }
    // Cuenta creada: iniciamos sesión de una vez.
    const sesion = await iniciarSesion(body.email, body.password);
    return NextResponse.json({ usuario: { nombre: sesion.usuario.nombre, email: sesion.usuario.email } });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 400 });
  }
}
