import "server-only";
import { leerSesion, guardarSesion, borrarSesion, type Sesion } from "./sesion";

/**
 * Cliente del gateway para el servidor de Next (BFF de la tienda). Agrega el token de la sesión del cliente
 * y lo renueva con el refresh token. Nunca se llama desde el navegador: solo desde route handlers y server components.
 */

const GATEWAY = process.env.GATEWAY_URL || "http://localhost:8000";
const MARGEN_MS = 60_000;

export class ErrorApi extends Error {
  constructor(public status: number, public detalle: string, public cuerpo?: unknown) {
    super(detalle);
  }
}

async function postLogin(username: string, password: string) {
  const r = await fetch(`${GATEWAY}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ username, password }),
    cache: "no-store",
  });
  if (!r.ok) {
    const cuerpo = await r.json().catch(() => ({}));
    throw new ErrorApi(r.status, cuerpo?.detail || "No se pudo iniciar sesión", cuerpo);
  }
  return r.json() as Promise<{ access_token: string; refresh_token: string; expires_in: number }>;
}

async function getMe(accessToken: string) {
  const r = await fetch(`${GATEWAY}/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!r.ok) throw new ErrorApi(r.status, "No se pudo leer el perfil");
  return r.json() as Promise<{ id: string; email: string; rol: string; nombre?: string | null }>;
}

/** Login + perfil, y guarda la sesión en la cookie. */
export async function iniciarSesion(username: string, password: string): Promise<Sesion> {
  const tok = await postLogin(username, password);
  const me = await getMe(tok.access_token);
  const sesion: Sesion = {
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token,
    expiraEn: Date.now() + tok.expires_in * 1000,
    usuario: { id: me.id, email: me.email, nombre: me.nombre },
  };
  guardarSesion(sesion);
  return sesion;
}

/** Registro público (siempre crea CLIENTE). Devuelve un posible mensaje de verificación. */
export async function registrar(datos: {
  email: string;
  password: string;
  nombre?: string;
  telefono?: string;
  tipo_documento?: string;
  numero_documento?: string;
}) {
  const r = await fetch(`${GATEWAY}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
    cache: "no-store",
  });
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new ErrorApi(r.status, cuerpo?.detail || "No se pudo crear la cuenta", cuerpo);
  }
  // 202 = cuenta de tienda física por verificar; 200 = creada normal.
  return { status: r.status, cuerpo };
}

async function refrescar(sesion: Sesion): Promise<Sesion> {
  const r = await fetch(`${GATEWAY}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: sesion.refreshToken }),
    cache: "no-store",
  });
  if (!r.ok) {
    borrarSesion();
    throw new ErrorApi(401, "Tu sesión expiró. Vuelve a iniciar sesión.");
  }
  const tok = (await r.json()) as { access_token: string; refresh_token: string; expires_in: number };
  const nueva: Sesion = {
    ...sesion,
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token,
    expiraEn: Date.now() + tok.expires_in * 1000,
  };
  guardarSesion(nueva);
  return nueva;
}

async function sesionVigente(): Promise<Sesion> {
  let sesion = leerSesion();
  if (!sesion) throw new ErrorApi(401, "No has iniciado sesión");
  if (sesion.expiraEn - Date.now() < MARGEN_MS) {
    sesion = await refrescar(sesion);
  }
  return sesion;
}

export interface OpcionesApi {
  method?: string;
  body?: unknown;
  form?: FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
  cache?: RequestCache;
}

function construirUrl(ruta: string, query?: OpcionesApi["query"]): string {
  const url = new URL(`${GATEWAY}${ruta}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

/** Llamada pública al gateway (sin token): catálogo, reglas, calendario. */
export async function apiPublico<T = unknown>(ruta: string, opts: OpcionesApi = {}): Promise<T> {
  const r = await fetch(construirUrl(ruta, opts.query), {
    method: opts.method || (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: opts.cache || "no-store",
  });
  if (!r.ok) {
    const cuerpo = await r.json().catch(() => ({}));
    const detalle = typeof cuerpo?.detail === "string" ? cuerpo.detail : `Error ${r.status}`;
    throw new ErrorApi(r.status, detalle, cuerpo);
  }
  const tipo = r.headers.get("content-type") || "";
  return (tipo.includes("application/json") ? await r.json() : await r.text()) as T;
}

/** Llamada autenticada: usa el token del cliente y lo renueva si hace falta. */
export async function api<T = unknown>(ruta: string, opts: OpcionesApi = {}): Promise<T> {
  let sesion = await sesionVigente();

  const ejecutar = async (token: string) => {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    let cuerpo: BodyInit | undefined;
    if (opts.form) {
      cuerpo = opts.form;
    } else if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      cuerpo = JSON.stringify(opts.body);
    }
    return fetch(construirUrl(ruta, opts.query), {
      method: opts.method || (opts.body || opts.form ? "POST" : "GET"),
      headers,
      body: cuerpo,
      cache: opts.cache || "no-store",
    });
  };

  let r = await ejecutar(sesion.accessToken);
  if (r.status === 401) {
    sesion = await refrescar(sesion);
    r = await ejecutar(sesion.accessToken);
  }
  if (!r.ok) {
    const cuerpo = await r.json().catch(() => ({}));
    const detalle = typeof cuerpo?.detail === "string" ? cuerpo.detail : `Error ${r.status}`;
    throw new ErrorApi(r.status, detalle, cuerpo);
  }
  if (r.status === 204) return undefined as T;
  const tipo = r.headers.get("content-type") || "";
  return (tipo.includes("application/json") ? await r.json() : await r.text()) as T;
}

export async function cerrarSesionBackend(): Promise<void> {
  const sesion = leerSesion();
  if (sesion) {
    await fetch(`${GATEWAY}/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: sesion.refreshToken }),
      cache: "no-store",
    }).catch(() => {});
  }
  borrarSesion();
}
