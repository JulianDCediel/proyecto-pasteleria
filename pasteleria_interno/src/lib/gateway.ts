import "server-only";
import { leerSesion, guardarSesion, borrarSesion, type Sesion } from "./sesion";

/**
 * Cliente del gateway para el servidor de Next. Agrega el token de la sesión y lo renueva
 * de forma transparente con el refresh token cuando el access token está por vencer o el backend
 * devuelve 401. Nunca se llama desde el navegador: solo desde route handlers y server components.
 */

const GATEWAY = process.env.GATEWAY_URL || "http://localhost:8000";
const MARGEN_MS = 60_000; // Renovar si quedan menos de 60 s de vida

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
  return r.json() as Promise<{ id: string; rol: Sesion["usuario"]["rol"]; nombre?: string; id_sucursal?: number | null }>;
}

/** Login + perfil, y guarda la sesión en la cookie. Lo usa el route handler de /api/login. */
export async function iniciarSesion(username: string, password: string): Promise<Sesion> {
  const tok = await postLogin(username, password);
  const me = await getMe(tok.access_token);
  if (me.rol === "CLIENTE") {
    throw new ErrorApi(403, "Esta cuenta es de cliente. Usa la tienda, no el panel interno.");
  }
  const sesion: Sesion = {
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token,
    expiraEn: Date.now() + tok.expires_in * 1000,
    usuario: { id: me.id, rol: me.rol, nombre: me.nombre, id_sucursal: me.id_sucursal ?? null },
  };
  guardarSesion(sesion);
  return sesion;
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
  // Para subir archivos (imágenes de productos). Si se pasa, body se ignora.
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

/** Llama a una ruta del gateway con el token de la sesión. Reintenta una vez si el token caducó. */
export async function api<T = unknown>(ruta: string, opts: OpcionesApi = {}): Promise<T> {
  let sesion = await sesionVigente();

  const ejecutar = async (token: string) => {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    let cuerpo: BodyInit | undefined;
    if (opts.form) {
      cuerpo = opts.form; // fetch pone el Content-Type con el boundary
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

/** Igual que api(), pero devuelve la respuesta cruda. Para binarios (PDF/XML de facturas y nómina) que no deben pasar por JSON. */
export async function apiRaw(ruta: string, opts: OpcionesApi = {}): Promise<Response> {
  let sesion = await sesionVigente();
  const ejecutar = (token: string) =>
    fetch(construirUrl(ruta, opts.query), {
      method: opts.method || "GET",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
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
  return r;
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
