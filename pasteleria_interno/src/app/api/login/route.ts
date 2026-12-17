import { NextRequest, NextResponse } from "next/server";
import { iniciarSesion, ErrorApi } from "@/lib/gateway";
import { rutaInicio } from "@/lib/permisos";

// Login desde el formulario del panel. Guarda la sesión en cookie httpOnly y responde a dónde ir.
export async function POST(req: NextRequest) {
  let datos: { username?: string; password?: string };
  try {
    datos = await req.json();
  } catch {
    return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  }
  const { username, password } = datos;
  if (!username || !password) {
    return NextResponse.json({ error: "Escribe tu correo y contraseña" }, { status: 400 });
  }
  try {
    const sesion = await iniciarSesion(username.trim(), password);
    return NextResponse.json({ destino: rutaInicio(sesion.usuario.rol), rol: sesion.usuario.rol });
  } catch (e) {
    const err = e as ErrorApi;
    const status = err.status === 401 ? 401 : err.status || 502;
    const mensaje =
      status === 401 ? "Correo o contraseña incorrectos" : err.detalle || "No se pudo conectar con el servidor";
    return NextResponse.json({ error: mensaje }, { status });
  }
}
