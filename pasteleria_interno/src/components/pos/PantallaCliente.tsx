"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { cop } from "@/lib/formato";
import QrPago from "@/components/QrPago";
import { useEscucharPantalla, type EstadoPantalla, type LineaPantalla } from "@/lib/pantallaCliente";

export interface MarcaPantalla {
  nombre: string;
  emoji: string;
  logo: string | null;
  color_primario: string;
  eslogan: string | null;
}

interface Foto {
  nombre: string;
  imagen: string;
  categoria: string | null;
  desde: number | null;
}

// ------------------------------------------------------------------ colores a partir del color de la marca
function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const alfa = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;
const oscuro = (hex: string, f = 0.78) => `rgb(${rgb(hex).map((c) => Math.round(c * f)).join(",")})`;

const DECORACION = [
  { e: "🧁", top: "12%", left: "4%", t: 3.2, d: 0 },
  { e: "🍓", top: "70%", left: "6%", t: 2.4, d: 1.5 },
  { e: "🍰", top: "22%", left: "92%", t: 3, d: 0.8 },
  { e: "🎂", top: "78%", left: "90%", t: 3.4, d: 2.2 },
  { e: "🍪", top: "48%", left: "2%", t: 2.2, d: 3 },
  { e: "🍩", top: "55%", left: "95%", t: 2.4, d: 1 },
  { e: "✨", top: "8%", left: "48%", t: 1.8, d: 2.6 },
  { e: "🍫", top: "88%", left: "45%", t: 2.2, d: 0.4 },
];

const ESTILOS = `
@keyframes flotar { 0%,100% { transform: translateY(0) rotate(-6deg) } 50% { transform: translateY(-18px) rotate(6deg) } }
@keyframes aparecer { from { opacity: 0; transform: translateY(14px) scale(.98) } to { opacity: 1; transform: none } }
@keyframes entrarLinea { 0% { opacity: 0; transform: translateX(-24px) } 60% { opacity: 1 } 100% { transform: none } }
@keyframes resaltar { 0% { box-shadow: 0 0 0 0 var(--marca-suave); background: var(--marca-tenue) } 100% { box-shadow: 0 0 0 14px transparent; background: #fff } }
@keyframes latido { 0% { transform: scale(1) } 35% { transform: scale(1.07) } 100% { transform: scale(1) } }
@keyframes anillo { 0% { transform: scale(.8); opacity: .7 } 100% { transform: scale(1.8); opacity: 0 } }
@keyframes confeti { 0% { transform: translateY(-10vh) rotate(0) } 100% { transform: translateY(110vh) rotate(720deg) } }
@keyframes puntos { 0%,80%,100% { opacity: .2 } 40% { opacity: 1 } }
@keyframes zoomSuave { from { transform: scale(1.08) } to { transform: scale(1) } }
`;

// ------------------------------------------------------------------ pantalla
export default function PantallaCliente({ marca }: { marca: MarcaPantalla }) {
  const [estado, setEstado] = useState<EstadoPantalla>({ fase: "inactiva" });
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  useEscucharPantalla(setEstado);

  useEffect(() => {
    const f = () => setPantallaCompleta(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);

  const color = marca.color_primario;
  const vars = { "--marca-suave": alfa(color, 0.35), "--marca-tenue": alfa(color, 0.12) } as CSSProperties;

  return (
    <div
      className="relative flex h-screen select-none flex-col overflow-hidden text-tinta"
      style={{ ...vars, background: `radial-gradient(circle at 15% 20%, ${alfa(color, 0.1)}, transparent 45%), radial-gradient(circle at 85% 85%, ${alfa(color, 0.12)}, transparent 50%), #fffdfb` }}
    >
      <style>{ESTILOS}</style>

      {/* Postres flotando de fondo */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {DECORACION.map((x, i) => (
          <span key={i} className="absolute opacity-[0.16]" style={{ top: x.top, left: x.left, fontSize: `${x.t}rem`, animation: `flotar ${6 + (i % 3)}s ease-in-out ${x.d}s infinite` }}>
            {x.e}
          </span>
        ))}
      </div>

      <Encabezado marca={marca} />

      <main className="relative flex min-h-0 flex-1">
        {estado.fase === "inactiva" && <Bienvenida marca={marca} />}
        {(estado.fase === "venta" || estado.fase === "cobro") && <Compra estado={estado} color={color} />}
        {estado.fase === "esperando_pago" && <EsperandoPago estado={estado} color={color} />}
        {estado.fase === "pagado" && <Gracias estado={estado} color={color} />}
      </main>

      <footer className="relative flex items-center justify-center gap-2 py-2 text-sm text-tinta-suave">
        <span style={{ color }}>♥</span> Hecho con cariño en {marca.nombre}
      </footer>

      {!pantallaCompleta && (
        <button
          onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
          className="absolute bottom-3 right-3 z-10 rounded-lg border border-borde bg-white/90 px-3 py-1.5 text-xs font-medium text-tinta-suave shadow hover:text-tinta"
        >
          Pantalla completa
        </button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ encabezado con reloj
function Encabezado({ marca }: { marca: MarcaPantalla }) {
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    setAhora(new Date());
    const t = setInterval(() => setAhora(new Date()), 20_000);
    return () => clearInterval(t);
  }, []);
  const c = marca.color_primario;
  return (
    <header className="relative text-white" style={{ background: `linear-gradient(110deg, ${c}, ${oscuro(c)})` }}>
      <div className="flex items-center gap-4 px-8 py-4">
        <Logo marca={marca} tamano={52} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-2xl font-extrabold tracking-tight">{marca.nombre}</p>
          {marca.eslogan && <p className="truncate text-sm opacity-90">{marca.eslogan}</p>}
        </div>
        {ahora && (
          <div className="text-right">
            <p className="text-3xl font-bold tabular-nums">
              {ahora.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" })}
            </p>
            <p className="text-sm opacity-90">
              {((f) => f.charAt(0).toUpperCase() + f.slice(1))(
                ahora.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" }),
              )}
            </p>
          </div>
        )}
      </div>
      {/* Onda decorativa */}
      <svg className="absolute -bottom-[23px] left-0 h-6 w-full" viewBox="0 0 1200 24" preserveAspectRatio="none" aria-hidden>
        <path d="M0 0 H1200 V6 C1050 26 900 26 750 12 C600 -2 450 -2 300 12 C150 26 60 22 0 10 Z" fill={oscuro(c, 0.89)} />
      </svg>
    </header>
  );
}

function Logo({ marca, tamano }: { marca: MarcaPantalla; tamano: number }) {
  return marca.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={marca.logo} alt="" className="rounded-2xl bg-white object-contain p-1 shadow-md" style={{ width: tamano, height: tamano }} />
  ) : (
    <span className="flex items-center justify-center rounded-2xl bg-white shadow-md" style={{ width: tamano, height: tamano, fontSize: tamano * 0.6 }}>
      {marca.emoji}
    </span>
  );
}

// ------------------------------------------------------------------ sin venta: bienvenida con fotos de productos
function Bienvenida({ marca }: { marca: MarcaPantalla }) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [i, setI] = useState(0);
  const color = marca.color_primario;

  useEffect(() => {
    fetch("/api/pos/catalogo")
      .then((r) => r.json())
      .then((d) =>
        setFotos(
          ((d.productos || []) as { nombre: string; imagen: string | null; categoria: string | null; presentaciones: { precio: number }[] }[])
            .filter((p) => p.imagen)
            .map((p) => ({
              nombre: p.nombre,
              imagen: p.imagen!,
              categoria: p.categoria,
              desde: p.presentaciones?.length ? Math.min(...p.presentaciones.map((x) => x.precio)) : null,
            })),
        ),
      )
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (fotos.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % fotos.length), 6000);
    return () => clearInterval(t);
  }, [fotos.length]);

  const foto = fotos[i];
  return (
    <div className="flex flex-1 items-center justify-center gap-16 px-14 py-10">
      <div className="max-w-md text-center" style={{ animation: "aparecer .8s ease" }}>
        <div className="relative mx-auto mb-8 w-fit">
          <span className="absolute inset-0 rounded-[2rem]" style={{ backgroundColor: alfa(color, 0.35), animation: "anillo 2.6s ease-out infinite" }} />
          <span className="relative block rounded-[2rem] p-4 shadow-xl" style={{ background: `linear-gradient(135deg, ${color}, ${oscuro(color)})` }}>
            <Logo marca={marca} tamano={104} />
          </span>
        </div>
        <p className="text-6xl font-extrabold tracking-tight">¡Bienvenido!</p>
        <p className="mt-4 text-2xl text-tinta-suave">Qué bueno tenerte por aquí.</p>
        <p className="mt-6 inline-flex items-center gap-2 rounded-full px-5 py-2 text-lg font-semibold" style={{ backgroundColor: alfa(color, 0.12), color: oscuro(color, 0.85) }}>
          🧾 Aquí verás tu compra mientras la registramos
        </p>
      </div>

      {foto && (
        <div className="hidden w-[44%] max-w-xl md:block">
          <figure key={foto.imagen} className="overflow-hidden rounded-[2rem] bg-white shadow-2xl ring-8 ring-white" style={{ animation: "aparecer .9s ease" }}>
            <div className="relative aspect-[4/3] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={foto.imagen} alt={foto.nombre} className="h-full w-full object-cover" style={{ animation: "zoomSuave 6s ease-out" }} />
              {foto.categoria && (
                <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-sm font-semibold shadow" style={{ color }}>
                  {foto.categoria}
                </span>
              )}
            </div>
            <figcaption className="flex items-center justify-between gap-4 px-6 py-4">
              <span className="truncate text-2xl font-bold">{foto.nombre}</span>
              {foto.desde != null && (
                <span className="whitespace-nowrap text-lg text-tinta-suave">
                  desde <b style={{ color }}>{cop(foto.desde)}</b>
                </span>
              )}
            </figcaption>
          </figure>
          {fotos.length > 1 && (
            <div className="mt-5 flex justify-center gap-2">
              {fotos.map((_, k) => (
                <span key={k} className="h-2 rounded-full transition-all duration-500" style={{ width: k === i ? 28 : 8, backgroundColor: k === i ? color : alfa(color, 0.25) }} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ venta en curso y cobro
const claveLinea = (l: LineaPantalla) => `${l.nombre}|${l.presentacion}`;

function Foto({ src, tamano, color, redondeo = "rounded-xl" }: { src?: string | null; tamano: number; color: string; redondeo?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${redondeo} object-cover`} style={{ width: tamano, height: tamano }} />
  ) : (
    <span className={`flex items-center justify-center ${redondeo}`} style={{ width: tamano, height: tamano, fontSize: tamano * 0.5, backgroundColor: alfa(color, 0.12) }}>
      🍰
    </span>
  );
}

function Compra({ estado, color }: { estado: Extract<EstadoPantalla, { fase: "venta" | "cobro" }>; color: string }) {
  // Detecta cuál fue el último producto que se agregó o al que se le subió la cantidad, para destacarlo
  const previas = useRef<Map<string, number>>(new Map());
  const [ultimo, setUltimo] = useState<{ clave: string; vez: number } | null>(null);
  useEffect(() => {
    let cambio: string | null = null;
    for (const l of estado.lineas) if (l.cantidad > (previas.current.get(claveLinea(l)) ?? 0)) cambio = claveLinea(l);
    previas.current = new Map(estado.lineas.map((l) => [claveLinea(l), l.cantidad]));
    if (cambio) setUltimo((u) => ({ clave: cambio!, vez: (u?.vez ?? 0) + 1 }));
  }, [estado.lineas]);

  const destacado = estado.lineas.find((l) => claveLinea(l) === ultimo?.clave) ?? estado.lineas[estado.lineas.length - 1];
  const fila = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fila.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [ultimo?.vez]);

  const cobro = estado.fase === "cobro" ? estado.cobro : null;
  const nombre = estado.cliente?.split(" ")[0];
  const puntos = Math.floor(estado.total / 1000); // regla del servicio de clientes: 1 punto por cada $1.000
  const fotos = estado.lineas.filter((l) => l.imagen).slice(0, 4);

  return (
    <>
      <section className="flex min-w-0 flex-1 flex-col gap-5 px-10 pb-6 pt-9">
        <div className="flex items-center gap-3">
          <span className="text-3xl">{nombre ? "👋" : "🛍️"}</span>
          <h2 className="text-2xl font-bold">{nombre ? `¡Hola, ${nombre}! Esta es tu compra` : "Esta es tu compra"}</h2>
        </div>

        {/* Producto destacado: lo último que se agregó */}
        {destacado && (
          <div
            key={ultimo?.vez ?? 0}
            className="relative flex items-center gap-7 overflow-hidden rounded-[2rem] p-5 pr-8 shadow-xl"
            style={{ background: `linear-gradient(120deg, #fff 35%, ${alfa(color, 0.16)})`, border: `2px solid ${alfa(color, 0.25)}`, animation: "aparecer .5s ease" }}
          >
            <span className="absolute -right-10 -top-12 h-40 w-40 rounded-full" style={{ backgroundColor: alfa(color, 0.1) }} aria-hidden />
            <div className="relative shrink-0">
              <div className="overflow-hidden rounded-3xl shadow-lg ring-4 ring-white">
                <div style={{ animation: "zoomSuave 1.2s ease-out" }}>
                  <Foto src={destacado.imagen} tamano={150} color={color} redondeo="rounded-3xl" />
                </div>
              </div>
              <span
                className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-sm font-bold text-white shadow-md"
                style={{ backgroundColor: color, animation: "latido .6s ease .2s" }}
              >
                ✓ Agregado
              </span>
            </div>
            <div className="relative min-w-0 flex-1">
              <p className="text-sm font-semibold uppercase tracking-widest" style={{ color }}>
                Último producto
              </p>
              <p className="mt-1 truncate text-4xl font-extrabold tracking-tight">{destacado.nombre}</p>
              <p className="mt-1 text-xl text-tinta-suave">{destacado.presentacion}</p>
              <div className="mt-3 flex items-baseline gap-4">
                <span className="rounded-xl bg-white px-3 py-1 text-xl font-semibold shadow-sm">
                  {destacado.cantidad} × {cop(destacado.precio)}
                </span>
                <span className="text-3xl font-extrabold" style={{ color }}>
                  {cop(destacado.cantidad * destacado.precio)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* El pedido completo como un tiquete */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col rounded-t-3xl bg-white px-6 pt-5 shadow-lg ring-1 ring-borde">
            <div className="flex items-center justify-between border-b-2 border-dashed border-borde pb-3 text-sm font-bold uppercase tracking-widest text-tinta-suave">
              <span>🧾 Tu pedido</span>
              <span>Valor</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-2">
              {estado.lineas.map((l) => {
                const esUltimo = claveLinea(l) === claveLinea(destacado!);
                return (
                  <div
                    key={claveLinea(l)}
                    ref={esUltimo ? fila : undefined}
                    className="flex items-center gap-4 rounded-2xl px-3 py-2.5 transition-colors duration-700"
                    style={esUltimo ? { backgroundColor: alfa(color, 0.1), boxShadow: `inset 4px 0 0 ${color}` } : undefined}
                  >
                    <Foto src={l.imagen} tamano={46} color={color} />
                    <span className="flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-base font-bold" style={{ backgroundColor: alfa(color, 0.14), color: oscuro(color, 0.8) }}>
                      {l.cantidad}×
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xl font-semibold">{l.nombre}</p>
                      <p className="text-base text-tinta-suave">{l.presentacion}</p>
                    </div>
                    <span className="text-xl font-bold tabular-nums">{cop(l.precio * l.cantidad)}</span>
                  </div>
                );
              })}
            </div>
          </div>
          {/* Borde de sierra del tiquete */}
          <div
            className="h-4 drop-shadow"
            style={{ background: "radial-gradient(circle at 10px 0, transparent 9px, #fff 10px) repeat-x", backgroundSize: "20px 16px" }}
            aria-hidden
          />
        </div>
      </section>

      <aside
        className="relative flex w-[36%] min-w-[340px] flex-col justify-center gap-6 overflow-hidden p-10 text-white"
        style={{ background: `linear-gradient(160deg, ${color}, ${oscuro(color, 0.7)})` }}
      >
        <span className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" aria-hidden />
        <span className="absolute -bottom-20 -left-10 h-64 w-64 rounded-full bg-white/10" aria-hidden />
        <span className="absolute bottom-24 right-8 text-7xl opacity-20" style={{ animation: "flotar 7s ease-in-out infinite" }} aria-hidden>🧁</span>

        <div className="relative">
          {/* Fotos de lo que lleva */}
          <div className="flex items-center">
            {fotos.map((l, k) => (
              <span key={claveLinea(l)} className="-ml-3 first:ml-0 overflow-hidden rounded-full ring-4" style={{ zIndex: 10 - k, ["--tw-ring-color" as string]: oscuro(color, 0.85) }}>
                <Foto src={l.imagen} tamano={54} color={color} redondeo="rounded-full" />
              </span>
            ))}
            <span className="ml-3 rounded-full bg-white/20 px-3 py-1 text-base font-semibold">
              {estado.unidades} {estado.unidades === 1 ? "producto" : "productos"}
            </span>
          </div>

          <p className="mt-6 text-2xl font-semibold opacity-90">Total a pagar</p>
          <p key={estado.total} className="text-7xl font-extrabold leading-tight tracking-tight drop-shadow-sm" style={{ animation: "latido .5s ease" }}>
            {cop(estado.total)}
          </p>

          {nombre && puntos > 0 && !cobro && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-lg font-semibold shadow-md" style={{ color: oscuro(color, 0.85) }}>
              ⭐ Con esta compra sumas {puntos} {puntos === 1 ? "punto" : "puntos"}
            </p>
          )}
        </div>

        {cobro && (
          <div className="relative space-y-3 rounded-3xl bg-white p-6 text-xl text-tinta shadow-xl" style={{ animation: "aparecer .4s ease" }}>
            {cobro.saldo > 0 && (
              <>
                <Fila etiqueta="Abono de hoy" valor={cop(cobro.aCobrar)} color={color} fuerte />
                <Fila etiqueta="Saldo para la entrega" valor={cop(cobro.saldo)} color={color} />
              </>
            )}
            {cobro.metodo === "EFECTIVO" ? (
              cobro.recibido > 0 ? (
                <>
                  <Fila etiqueta="💵 Recibido" valor={cop(cobro.recibido)} color={color} />
                  <div className="border-t border-dashed border-borde" />
                  {cobro.vueltas >= 0 ? (
                    <Fila etiqueta="Tus vueltas" valor={cop(cobro.vueltas)} color={color} fuerte />
                  ) : (
                    <Fila etiqueta="Faltan" valor={cop(-cobro.vueltas)} color={color} fuerte />
                  )}
                </>
              ) : (
                <p className="text-center">💵 Pago en efectivo</p>
              )
            ) : (
              <p className="flex items-center gap-3">
                <span className="text-3xl">📱</span>
                <span>Pago por transferencia. En un momento aparece el código QR para que lo escanees.</span>
              </p>
            )}
          </div>
        )}
      </aside>
    </>
  );
}

function Fila({ etiqueta, valor, color, fuerte }: { etiqueta: string; valor: string; color: string; fuerte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-tinta-suave">{etiqueta}</span>
      <span key={valor} className={fuerte ? "text-4xl font-extrabold" : "font-semibold"} style={fuerte ? { color, animation: "latido .4s ease" } : undefined}>
        {valor}
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ pago con QR
function EsperandoPago({ estado, color }: { estado: Extract<EstadoPantalla, { fase: "esperando_pago" }>; color: string }) {
  const pasos = [
    { icono: "📱", texto: "Abre la app de tu banco, Nequi o Daviplata" },
    { icono: "📷", texto: "Escanea el código QR" },
    { icono: "✅", texto: "Confirma el pago y listo" },
  ];
  return (
    <div className="flex flex-1 items-center justify-center gap-16 p-10" style={{ animation: "aparecer .6s ease" }}>
      <div className="max-w-lg">
        <p className="text-2xl font-semibold text-tinta-suave">Valor a pagar</p>
        <p className="text-7xl font-extrabold tracking-tight" style={{ color }}>{cop(estado.monto)}</p>
        <ol className="mt-8 space-y-4">
          {pasos.map((p, k) => (
            <li key={k} className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-borde">
              <span className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-white" style={{ backgroundColor: color }}>
                {k + 1}
              </span>
              <span className="text-2xl">{p.icono}</span>
              <span className="text-xl font-medium">{p.texto}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col items-center">
        <div className="rounded-[2rem] p-3 shadow-2xl" style={{ background: `linear-gradient(135deg, ${color}, ${oscuro(color)})` }}>
          <div className="rounded-[1.5rem] bg-white p-3">
            {estado.qr ? (
              <QrPago valor={estado.qr} tamano={330} />
            ) : (
              <div className="flex h-[354px] w-[354px] items-center justify-center text-lg text-tinta-suave">Generando el código QR…</div>
            )}
          </div>
        </div>
        <p className="mt-5 flex items-center gap-1 text-xl font-semibold" style={{ color }}>
          Esperando tu pago
          {[0, 1, 2].map((k) => (
            <span key={k} style={{ animation: `puntos 1.4s ${k * 0.2}s infinite` }}>.</span>
          ))}
        </p>
        <p className="mt-1 text-sm text-tinta-suave">Pedido #{estado.pedidoId} · Pago seguro con Bre-B</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ venta terminada
function Gracias({ estado, color }: { estado: Extract<EstadoPantalla, { fase: "pagado" }>; color: string }) {
  const piezas = useMemo(
    () =>
      Array.from({ length: 60 }, (_, k) => ({
        left: Math.random() * 100,
        delay: Math.random() * 2.5,
        dur: 3 + Math.random() * 3,
        size: 8 + Math.random() * 10,
        color: [color, oscuro(color, 0.7), "#FFD166", "#06D6A0", "#8EC5FF", "#FFFFFF"][k % 6],
        redondo: k % 3 === 0,
      })),
    [color],
  );
  const nombre = estado.cliente?.split(" ")[0];
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden p-10 text-center">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {piezas.map((p, k) => (
          <span
            key={k}
            className="absolute top-0"
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: p.redondo ? p.size : p.size * 0.45,
              backgroundColor: p.color,
              borderRadius: p.redondo ? "999px" : "2px",
              boxShadow: "0 1px 2px rgba(0,0,0,.08)",
              animation: `confeti ${p.dur}s linear ${p.delay}s infinite`,
            }}
          />
        ))}
      </div>

      <div className="relative mb-8" style={{ animation: "aparecer .6s ease" }}>
        <span className="absolute inset-0 rounded-full" style={{ backgroundColor: alfa(color, 0.4), animation: "anillo 1.8s ease-out infinite" }} />
        <span className="relative flex h-32 w-32 items-center justify-center rounded-full text-7xl text-white shadow-xl" style={{ background: `linear-gradient(135deg, ${color}, ${oscuro(color)})` }}>
          ✓
        </span>
      </div>
      <p className="relative text-6xl font-extrabold tracking-tight" style={{ animation: "aparecer .8s ease" }}>
        ¡Gracias por tu compra{nombre ? `, ${nombre}` : ""}!
      </p>
      <p className="relative mt-5 rounded-full bg-white px-6 py-2 text-2xl text-tinta-suave shadow-sm ring-1 ring-borde">
        Pedido #{estado.pedidoId} · <b style={{ color }}>{cop(estado.abonado || estado.total)}</b> pagado
      </p>
      {estado.saldo > 0 && (
        <p className="relative mt-4 text-2xl font-semibold" style={{ color }}>
          Saldo pendiente para la entrega: {cop(estado.saldo)}
        </p>
      )}
      <p className="relative mt-8 text-3xl">🧁 ¡Vuelve pronto! 🍰</p>
    </div>
  );
}
