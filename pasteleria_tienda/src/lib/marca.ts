import "server-only";
import { cache } from "react";
import { apiPublico } from "./gateway";
import type { ConfigTienda } from "./tipos";

/**
 * Marca de la tienda (nombre, logo, colores, textos y contacto).
 * Se lee del backend (catalogo_web -> MongoDB) y la edita el CEO/GERENTE desde el panel interno.
 * Si el backend no responde, se usan los valores por defecto para que la tienda nunca se caiga.
 */

export const CONFIG_POR_DEFECTO: ConfigTienda = {
  nombre: "Mi Pastelería",
  nombre_corto: "Mi Pastelería",
  emoji: "🍰",
  logo: null,
  color_primario: "#E84C7E",
  etiqueta_portada: "Pastelería artesanal",
  titulo_portada: "Endulza tus momentos con",
  subtitulo_portada:
    "Tortas y postres hechos por encargo, con el cariño de siempre. Pide hoy y recógelo en tu sucursal el día que elijas.",
  descripcion: "Tortas y postres artesanales hechos por encargo, con el cariño de siempre.",
  mensaje_pie: "Hecho con cariño 💗",
  domicilio_habilitado: false,
  domicilio_nota: "",
};

/** Una sola consulta por petición aunque la usen el layout, la portada y el pie. */
export const obtenerConfiguracion = cache(async (): Promise<ConfigTienda> => {
  try {
    const cfg = await apiPublico<ConfigTienda>("/catalogo/configuracion");
    return { ...CONFIG_POR_DEFECTO, ...cfg };
  } catch {
    return CONFIG_POR_DEFECTO;
  }
});

// ---------------------------------------------------------------- Paleta a partir de un color
type RGB = [number, number, number];

function hexARgb(hex: string): RGB {
  const limpio = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : CONFIG_POR_DEFECTO.color_primario.slice(1);
  return [0, 2, 4].map((i) => parseInt(limpio.slice(i, i + 2), 16)) as RGB;
}

/** Mezcla un color con otro (t = cuánto del segundo). */
function mezclar(a: RGB, b: RGB, t: number): string {
  return a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(" ");
}

/** Variables CSS (canales RGB) que usa tailwind.config.ts. */
export function variablesCss(colorPrimario: string): string {
  const base = hexARgb(colorPrimario);
  const negro: RGB = [0, 0, 0];
  const blanco: RGB = [255, 255, 255];
  const vars: Record<string, string> = {
    marca: base.join(" "),
    "marca-600": mezclar(base, negro, 0.1),
    "marca-700": mezclar(base, negro, 0.25),
    "marca-200": mezclar(base, blanco, 0.6),
    "marca-100": mezclar(base, blanco, 0.8),
    "marca-50": mezclar(base, blanco, 0.92),
    crema: mezclar(base, blanco, 0.96),
    panel: mezclar(base, blanco, 0.91),
    borde: mezclar(base, blanco, 0.82),
  };
  return `:root{${Object.entries(vars).map(([k, v]) => `--${k}:${v};`).join("")}}`;
}
