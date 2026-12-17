import "server-only";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * Sesión del cliente en la tienda (patrón BFF).
 * Los tokens del backend NO viven en el navegador: se guardan en una cookie httpOnly firmada
 * que solo lee el servidor de Next.
 */

const COOKIE = "pasteleria_cliente";
const SECRET = process.env.SESSION_SECRET || "cambia-esta-clave";

export interface Sesion {
  accessToken: string;
  refreshToken: string;
  expiraEn: number; // epoch ms del access token
  usuario: { id: string; email: string; nombre?: string | null };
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
    maxAge: 60 * 60 * 24 * 7, // 7 días (lo que vive el refresh token)
  });
}

export function leerSesion(): Sesion | null {
  const cookie = cookies().get(COOKIE)?.value;
  return cookie ? desempaquetar(cookie) : null;
}

export function borrarSesion() {
  cookies().delete(COOKIE);
}
