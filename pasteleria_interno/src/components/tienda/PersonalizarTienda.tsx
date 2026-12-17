"use client";

import { useEffect, useState } from "react";

/** Igual al esquema ConfiguracionTienda del backend (catalogo_web/schemas/configuracion.py). */
export interface ConfigTienda {
  nombre: string;
  nombre_corto: string;
  emoji: string;
  logo?: string | null;
  color_primario: string;
  etiqueta_portada: string;
  titulo_portada: string;
  subtitulo_portada: string;
  descripcion: string;
  mensaje_pie: string;
  domicilio_habilitado: boolean;
  domicilio_nota: string;
  correo_asunto: string;
  correo_mensaje: string;
  correo_firma: string;
  telefono?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  direccion?: string | null;
  instagram?: string | null;
  facebook?: string | null;
}

const COLORES_SUGERIDOS = ["#E84C7E", "#C0392B", "#E67E22", "#8E5B3C", "#6D4C41", "#2E7D4F", "#1F7A8C", "#3F51B5", "#7B3FA0", "#222222"];
const EMOJIS = ["🍰", "🎂", "🧁", "🍩", "🥐", "🍪", "🥧", "🍫", "🍓", "🥖"];
const LADO_LOGO = 256; // px: el logo se reduce en el navegador para que pese poco

/** Reduce la imagen a un cuadrado de máx. 256 px y la devuelve como data URL (PNG). */
function prepararLogo(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!archivo.type.startsWith("image/") || archivo.type === "image/svg+xml") {
      reject(new Error("Sube una imagen PNG, JPG o WEBP"));
      return;
    }
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, LADO_LOGO / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen"));
    };
    img.src = url;
  });
}

/** Mezcla el color con blanco (t entre 0 y 1) para los fondos claros de la vista previa. */
function aclarar(hex: string, t: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#ffffff";
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${c.map((v) => Math.round(v + (255 - v) * t)).join(",")})`;
}

export default function PersonalizarTienda({ urlTienda }: { urlTienda: string }) {
  const [cfg, setCfg] = useState<ConfigTienda | null>(null);
  const [original, setOriginal] = useState<string>("");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/tienda/configuracion");
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "No se pudo cargar la configuración");
        setCfg(data.config);
        setOriginal(JSON.stringify(data.config));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error");
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  const cambiado = cfg !== null && JSON.stringify(cfg) !== original;

  function poner<K extends keyof ConfigTienda>(campo: K, valor: ConfigTienda[K]) {
    setCfg((c) => (c ? { ...c, [campo]: valor } : c));
    setAviso(null);
  }

  async function subirLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    try {
      poner("logo", await prepararLogo(archivo));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error con la imagen");
    }
  }

  async function guardar() {
    if (!cfg) return;
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const r = await fetch("/api/tienda/configuracion", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfg),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo guardar");
      setCfg(data.config);
      setOriginal(JSON.stringify(data.config));
      setAviso("¡Listo! La tienda web ya muestra los cambios.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) return <p className="p-6 text-sm text-tinta-suave">Cargando…</p>;
  if (!cfg) return <div className="m-6 tarjeta p-4 text-sm text-error">{error || "Sin datos"}</div>;

  const color = cfg.color_primario;

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6 aparecer">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Personalizar tienda</h1>
          <p className="text-sm text-tinta-suave">Nombre, logo, color, textos y contacto que ven tus clientes en la tienda web.</p>
        </div>
        <div className="flex gap-2">
          <a href={urlTienda} target="_blank" rel="noopener noreferrer" className="btn-plano">Ver tienda ↗</a>
          <button onClick={guardar} disabled={!cambiado || guardando} className="btn-marca">
            {guardando ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </div>

      {error && <div className="tarjeta mb-4 p-3 text-sm text-error">{error}</div>}
      {aviso && <div className="tarjeta mb-4 p-3 text-sm text-ok">{aviso}</div>}

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        {/* ------------------------------------------------------------- Formulario */}
        <div className="space-y-5">
          <Seccion titulo="Identidad">
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Nombre completo" ayuda="Título de la pestaña y pie de página">
                <input className="campo" maxLength={60} value={cfg.nombre} onChange={(e) => poner("nombre", e.target.value)} />
              </Campo>
              <Campo etiqueta="Nombre corto" ayuda="Se muestra en el encabezado y la portada">
                <input className="campo" maxLength={30} value={cfg.nombre_corto} onChange={(e) => poner("nombre_corto", e.target.value)} />
              </Campo>
            </div>

            <Campo etiqueta="Logo">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-borde bg-panel text-3xl">
                  {cfg.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cfg.logo} alt="Logo" className="h-full w-full rounded-xl object-contain" />
                  ) : (
                    cfg.emoji
                  )}
                </div>
                <label className="btn-plano cursor-pointer">
                  Subir imagen
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={subirLogo} />
                </label>
                {cfg.logo && (
                  <button className="btn-plano" onClick={() => poner("logo", null)}>Quitar logo</button>
                )}
              </div>
              {!cfg.logo && (
                <div className="mt-3">
                  <p className="mb-1 text-xs text-tinta-suave">Sin logo se usa este ícono:</p>
                  <div className="flex flex-wrap gap-1">
                    {EMOJIS.map((em) => (
                      <button
                        key={em}
                        onClick={() => poner("emoji", em)}
                        className={`h-10 w-10 rounded-xl text-xl transition ${cfg.emoji === em ? "bg-marca-100 ring-2 ring-marca" : "bg-white hover:bg-crema"}`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Campo>

            <Campo etiqueta="Color principal" ayuda="Botones, títulos y fondos de la tienda se calculan a partir de este color">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => poner("color_primario", e.target.value.toUpperCase())}
                  className="h-10 w-14 cursor-pointer rounded-lg border border-borde bg-white"
                />
                <input
                  className="campo w-28 font-mono"
                  value={color}
                  maxLength={7}
                  onChange={(e) => poner("color_primario", e.target.value)}
                />
                {COLORES_SUGERIDOS.map((c) => (
                  <button
                    key={c}
                    title={c}
                    onClick={() => poner("color_primario", c)}
                    className={`h-8 w-8 rounded-full border-2 ${color.toUpperCase() === c ? "border-tinta" : "border-white"} shadow`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </Campo>
          </Seccion>

          <Seccion titulo="Portada de la tienda">
            <Campo etiqueta="Etiqueta superior">
              <input className="campo" maxLength={60} value={cfg.etiqueta_portada} onChange={(e) => poner("etiqueta_portada", e.target.value)} />
            </Campo>
            <Campo etiqueta="Título" ayuda={`Se completa con el nombre corto: "${cfg.titulo_portada} ${cfg.nombre_corto}"`}>
              <input className="campo" maxLength={120} value={cfg.titulo_portada} onChange={(e) => poner("titulo_portada", e.target.value)} />
            </Campo>
            <Campo etiqueta="Subtítulo">
              <textarea className="campo" rows={2} maxLength={300} value={cfg.subtitulo_portada} onChange={(e) => poner("subtitulo_portada", e.target.value)} />
            </Campo>
          </Seccion>

          <Seccion titulo="Entregas">
            <div className="flex items-start justify-between gap-4 rounded-lg border border-borde p-3">
              <div>
                <p className="text-sm font-semibold">Pedidos a domicilio</p>
                <p className="text-xs text-tinta-suave">
                  {cfg.domicilio_habilitado
                    ? "Al finalizar la compra el cliente puede elegir entre recoger en tienda o recibir a domicilio."
                    : "Desactivado: los clientes solo pueden recoger su pedido en la sucursal."}
                </p>
              </div>
              <Interruptor activo={cfg.domicilio_habilitado} onCambio={(v) => poner("domicilio_habilitado", v)} />
            </div>
            {cfg.domicilio_habilitado && (
              <Campo etiqueta="Nota para el cliente (opcional)" ayuda="Se muestra al elegir domicilio. Ej.: zonas de cobertura o costo del envío.">
                <input
                  className="campo"
                  maxLength={200}
                  placeholder="Solo en el casco urbano. El costo del envío se acuerda por WhatsApp."
                  value={cfg.domicilio_nota}
                  onChange={(e) => poner("domicilio_nota", e.target.value)}
                />
              </Campo>
            )}
          </Seccion>

          <Seccion titulo="Correo de la factura">
            <p className="text-xs text-tinta-suave">
              Es el correo que recibe el cliente con su factura electrónica adjunta. Puedes usar estas variables y se
              reemplazan solas:{" "}
              {VARIABLES_CORREO.map((v) => (
                <code key={v.clave} className="mr-1 rounded bg-crema px-1 py-0.5 text-[11px] text-tinta" title={v.ayuda}>
                  {`{${v.clave}}`}
                </code>
              ))}
            </p>
            <Campo etiqueta="Asunto">
              <input className="campo" maxLength={150} value={cfg.correo_asunto} onChange={(e) => poner("correo_asunto", e.target.value)} />
            </Campo>
            <Campo etiqueta="Mensaje">
              <textarea className="campo" rows={4} maxLength={1000} value={cfg.correo_mensaje} onChange={(e) => poner("correo_mensaje", e.target.value)} />
            </Campo>
            <Campo etiqueta="Despedida / firma">
              <textarea className="campo" rows={2} maxLength={200} value={cfg.correo_firma} onChange={(e) => poner("correo_firma", e.target.value)} />
            </Campo>
            <VistaCorreo cfg={cfg} />
          </Seccion>

          <Seccion titulo="Pie de página y contacto">
            <Campo etiqueta="Descripción del negocio">
              <textarea className="campo" rows={2} maxLength={300} value={cfg.descripcion} onChange={(e) => poner("descripcion", e.target.value)} />
            </Campo>
            <Campo etiqueta="Frase final">
              <input className="campo" maxLength={80} value={cfg.mensaje_pie} onChange={(e) => poner("mensaje_pie", e.target.value)} />
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Teléfono">
                <input className="campo" maxLength={30} value={cfg.telefono || ""} onChange={(e) => poner("telefono", e.target.value)} />
              </Campo>
              <Campo etiqueta="WhatsApp" ayuda="Con indicativo, ej. 573001234567">
                <input className="campo" maxLength={30} value={cfg.whatsapp || ""} onChange={(e) => poner("whatsapp", e.target.value)} />
              </Campo>
              <Campo etiqueta="Correo">
                <input className="campo" type="email" maxLength={120} value={cfg.email || ""} onChange={(e) => poner("email", e.target.value)} />
              </Campo>
              <Campo etiqueta="Dirección">
                <input className="campo" maxLength={200} value={cfg.direccion || ""} onChange={(e) => poner("direccion", e.target.value)} />
              </Campo>
              <Campo etiqueta="Instagram" ayuda="@usuario o enlace">
                <input className="campo" maxLength={200} value={cfg.instagram || ""} onChange={(e) => poner("instagram", e.target.value)} />
              </Campo>
              <Campo etiqueta="Facebook" ayuda="usuario o enlace">
                <input className="campo" maxLength={200} value={cfg.facebook || ""} onChange={(e) => poner("facebook", e.target.value)} />
              </Campo>
            </div>
          </Seccion>
        </div>

        {/* ------------------------------------------------------------- Vista previa */}
        <div className="lg:sticky lg:top-6 lg:self-start">
          <p className="etiqueta">Vista previa</p>
          <div className="overflow-hidden rounded-2xl border border-borde bg-white shadow-suave">
            <div className="flex items-center justify-between border-b px-3 py-2" style={{ background: aclarar(color, 0.96), borderColor: aclarar(color, 0.82) }}>
              <div className="flex items-center gap-2">
                {cfg.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cfg.logo} alt="" className="h-6 w-6 rounded object-contain" />
                ) : (
                  <span className="text-lg">{cfg.emoji}</span>
                )}
                <span className="font-bold" style={{ color }}>{cfg.nombre_corto || "Nombre"}</span>
              </div>
              <span className="rounded-full px-3 py-1 text-xs font-semibold text-white" style={{ background: color }}>Carrito</span>
            </div>
            <div className="px-4 py-8 text-center" style={{ background: `linear-gradient(${aclarar(color, 0.8)}, ${aclarar(color, 0.96)})` }}>
              <span className="inline-block rounded-full bg-white/70 px-3 py-0.5 text-xs font-semibold" style={{ color }}>
                {cfg.etiqueta_portada}
              </span>
              <p className="mt-2 text-lg font-bold leading-tight">
                {cfg.titulo_portada} <span style={{ color }}>{cfg.nombre_corto}</span>
              </p>
              <p className="mt-2 text-xs text-tinta-suave">{cfg.subtitulo_portada}</p>
              <span className="mt-4 inline-block rounded-full px-4 py-1.5 text-xs font-semibold text-white" style={{ background: color }}>
                Agregar al carrito
              </span>
            </div>
            <div className="px-4 py-3 text-center text-[11px] text-tinta-suave" style={{ background: aclarar(color, 0.91) }}>
              © {new Date().getFullYear()} {cfg.nombre}
              {cfg.mensaje_pie ? ` · ${cfg.mensaje_pie}` : ""}
            </div>
          </div>
          {cambiado && <p className="mt-2 text-xs text-alerta">Tienes cambios sin guardar.</p>}
        </div>
      </div>
    </div>
  );
}

const VARIABLES_CORREO = [
  { clave: "cliente", ayuda: "Nombre del cliente", ejemplo: "Laura" },
  { clave: "tienda", ayuda: "Nombre completo de la tienda", ejemplo: "" },
  { clave: "pedido", ayuda: "Número del pedido", ejemplo: "128" },
  { clave: "factura", ayuda: "Número de la factura electrónica", ejemplo: "SETP990000128" },
];

/** Vista previa del correo con datos de ejemplo (igual estructura que el que arma el backend en ventas). */
function VistaCorreo({ cfg }: { cfg: ConfigTienda }) {
  const rellenar = (t: string) =>
    VARIABLES_CORREO.reduce((s, v) => s.split(`{${v.clave}}`).join(v.clave === "tienda" ? cfg.nombre : v.ejemplo), t);
  const color = /^#[0-9a-f]{6}$/i.test(cfg.color_primario) ? cfg.color_primario : "#E84C7E";
  return (
    <div>
      <p className="etiqueta">Vista previa (datos de ejemplo)</p>
      <div className="rounded-lg border border-borde bg-panel p-3">
        <p className="mb-2 text-xs text-tinta-suave">
          <b>Asunto:</b> {rellenar(cfg.correo_asunto)}
        </p>
        <div className="overflow-hidden rounded-xl border border-borde bg-white text-sm">
          <div className="px-4 py-3 text-center font-bold text-white" style={{ background: color }}>
            {cfg.emoji} {cfg.nombre}
          </div>
          <div className="space-y-2 p-4">
            <p>Hola <b>Laura</b>,</p>
            <p className="whitespace-pre-line">{rellenar(cfg.correo_mensaje)}</p>
            <p className="text-xs text-tinta-suave">Número de factura: SETP990000128</p>
            <span className="inline-block rounded-full px-4 py-1.5 text-xs font-semibold text-white" style={{ background: color }}>
              Ver factura en línea
            </span>
            <p className="whitespace-pre-line pt-2">{rellenar(cfg.correo_firma)}</p>
            <p className="text-xs text-tinta-suave">📎 factura_SETP990000128.pdf</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Interruptor({ activo, onCambio }: { activo: boolean; onCambio: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      onClick={() => onCambio(!activo)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${activo ? "bg-marca" : "bg-gray-300"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${activo ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="tarjeta space-y-3 p-4">
      <h2 className="font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="etiqueta">{etiqueta}</label>
      {children}
      {ayuda && <p className="mt-1 text-xs text-tinta-suave">{ayuda}</p>}
    </div>
  );
}
