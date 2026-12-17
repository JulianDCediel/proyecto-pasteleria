import "server-only";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * Sesión del panel interno (patrón BFF).
 * Los tokens de Factus/auth NO viven en el navegador: se guardan en una cookie httpOnly firmada
 * que solo lee el servidor de Next. Así un XSS en el panel no puede robar la sesión del backend.
 */

const COOKIE = "pasteleria_sesion";
const SECRET = process.env.SESSION_SECRET || "cambia-esta-clave";

export type Rol = "CEO" | "GERENTE" | "VENDEDOR" | "PASTELERA" | "CONTADOR" | "CLIENTE";

export interface Sesion {
  accessToken: string;
  refreshToken: string;
  // Vencimiento del access token en epoch ms; se renueva un poco antes.
  expiraEn: number;
  usuario: { id: string; rol: Rol; nombre?: string | null; id_sucursal?: number | null };
}

function firmar(valor: string): string {
  return createHmac("sha256", SECRET).update(valor).digest("base64url");
}

function empaquetar(sesion: Sesion): string {
  const cuerpo = Buffer.from(JSON.stringify(sesion)).toString("base64url");
  return `${cuerpo}.${firmar(cuerpo)}`;
}

function desempaquetar(cookie: string): Sesion | null {
  const punto = cookie.lastIndexOf(".");
  if (punto < 0) return null;
  const cuerpo = cookie.slice(0, punto);
  const firma = cookie.slice(punto + 1);
  const esperada = firmar(cuerpo);
  // Comparación en tiempo constante para no filtrar la firma por el tiempo de respuesta.
  if (firma.length !== esperada.length || !timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(cuerpo, "base64url").toString("utf8")) as Sesion;
  } catch {
    return null;
  }
}

export function guardarSesion(sesion: Sesion) {
  cookies().set(COOKIE, empaquetar(sesion), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // La cookie vive lo que el refresh token (7 días)
  });
}

export function leerSesion(): Sesion | null {
  const cookie = cookies().get(COOKIE)?.value;
  return cookie ? desempaquetar(cookie) : null;
}

export function borrarSesion() {
  cookies().delete(COOKIE);
}
