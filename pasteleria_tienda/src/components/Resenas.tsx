"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Estrellas from "./Estrellas";

export interface Resena {
  id: string;
  calificacion: number;
  comentario?: string | null;
  nombre_cliente?: string;
  fecha?: string;
}
export interface ResumenResenas {
  promedio: number;
  total: number;
  distribucion: Record<string, number>;
}

const POR_PAGINA = 10;

function fechaCorta(f?: string) {
  if (!f) return "";
  const d = new Date(f.endsWith("Z") ? f : f + "Z");
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
}

export default function Resenas({
  productoId,
  resenasIniciales,
  resumen,
}: {
  productoId: number;
  resenasIniciales: Resena[];
  resumen: ResumenResenas;
}) {
  const router = useRouter();
  const [resenas, setResenas] = useState(resenasIniciales);
  const [hayMas, setHayMas] = useState(resenasIniciales.length === POR_PAGINA);
  const [cargando, setCargando] = useState(false);
  // null = consultando. Si no puede: sin_sesion | sin_compra | ya_reseno | error
  const [permiso, setPermiso] = useState<{ puede: boolean; motivo: string | null } | null>(null);

  // Formulario
  const [estrellas, setEstrellas] = useState(0);
  const [hover, setHover] = useState(0);
  const [comentario, setComentario] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviada, setEnviada] = useState(false);

  // Tras publicar, router.refresh() trae la lista nueva desde el servidor.
  useEffect(() => {
    setResenas(resenasIniciales);
    setHayMas(resenasIniciales.length === POR_PAGINA);
  }, [resenasIniciales]);

  useEffect(() => {
    fetch(`/api/catalogo/${productoId}/resenas/puedo`)
      .then((r) => r.json())
      .then((p) => setPermiso({ puede: !!p.puede, motivo: p.motivo ?? null }))
      .catch(() => setPermiso({ puede: false, motivo: "error" }));
  }, [productoId]);

  async function verMas() {
    setCargando(true);
    try {
      const r = await fetch(`/api/catalogo/${productoId}/resenas?skip=${resenas.length}&limit=${POR_PAGINA}`);
      const data = await r.json();
      if (r.ok) {
        setResenas((prev) => [...prev, ...data.resenas]);
        setHayMas(data.resenas.length === POR_PAGINA);
      }
    } finally {
      setCargando(false);
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (estrellas === 0) return setError("Elige cuántas estrellas le das.");
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch(`/api/catalogo/${productoId}/resenas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calificacion: estrellas, comentario }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo guardar tu reseña");
      setEnviada(true);
      router.refresh(); // recarga el promedio y la lista
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setEnviando(false);
    }
  }

  const activa = hover || estrellas;

  return (
    <section className="mt-12">
      <h2 className="mb-4 text-lg font-bold">Reseñas de clientes</h2>

      <div className="grid gap-6 md:grid-cols-[280px_1fr]">
        {/* Resumen + formulario */}
        <div className="space-y-4">
          <div className="tarjeta p-5">
            <div className="flex items-end gap-3">
              <span className="text-4xl font-bold">{resumen.total ? resumen.promedio.toFixed(1) : "–"}</span>
              <div className="pb-1">
                <Estrellas valor={resumen.promedio} tamano="lg" />
                <p className="text-xs text-tinta-suave">{resumen.total === 1 ? "1 reseña" : `${resumen.total} reseñas`}</p>
              </div>
            </div>
            <div className="mt-4 space-y-1.5">
              {[5, 4, 3, 2, 1].map((n) => {
                const cant = resumen.distribucion[String(n)] || 0;
                const pct = resumen.total ? (cant / resumen.total) * 100 : 0;
                return (
                  <div key={n} className="flex items-center gap-2 text-xs">
                    <span className="w-6 text-tinta-suave">{n} ★</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-panel">
                      <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-6 text-right text-tinta-suave">{cant}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="tarjeta p-5">
            <p className="mb-2 font-semibold">¿Lo probaste? Califícalo</p>
            {enviada ? (
              <p className="text-sm text-ok">¡Gracias por tu reseña!</p>
            ) : permiso === null ? (
              <p className="text-sm text-tinta-suave">Cargando…</p>
            ) : permiso.motivo === "sin_sesion" ? (
              <p className="text-sm text-tinta-suave">
                <Link href={`/login?volver=/producto/${productoId}`} className="font-semibold text-rosa hover:underline">
                  Inicia sesión
                </Link>{" "}
                para calificar. Solo pueden opinar quienes ya compraron este producto.
              </p>
            ) : permiso.motivo === "sin_compra" ? (
              <p className="text-sm text-tinta-suave">
                🛍️ Podrás calificar este producto cuando lo compres y recibas tu pedido.
              </p>
            ) : permiso.motivo === "ya_reseno" ? (
              <p className="text-sm text-tinta-suave">✅ Ya calificaste este producto. ¡Gracias!</p>
            ) : !permiso.puede ? (
              <p className="text-sm text-tinta-suave">No pudimos verificar tu compra en este momento. Intenta más tarde.</p>
            ) : (
              <form onSubmit={enviar} className="space-y-3">
                <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setEstrellas(n)}
                      onMouseEnter={() => setHover(n)}
                      className={`text-3xl leading-none transition hover:scale-110 ${n <= activa ? "text-amber-400" : "text-borde"}`}
                      aria-label={`${n} estrellas`}
                    >
                      ★
                    </button>
                  ))}
                </div>
                <textarea
                  className="campo"
                  rows={3}
                  maxLength={500}
                  placeholder="Cuéntanos qué te pareció (opcional)"
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                />
                {error && <p className="rounded-lg bg-rosa-50 px-3 py-2 text-sm text-rosa-600">{error}</p>}
                <button type="submit" disabled={enviando} className="btn-rosa w-full">
                  {enviando ? "Enviando…" : "Publicar reseña"}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Lista */}
        <div>
          {resenas.length === 0 ? (
            <div className="tarjeta p-8 text-center text-sm text-tinta-suave">
              Este producto aún no tiene reseñas. ¡Sé el primero en calificarlo!
            </div>
          ) : (
            <div className="space-y-3">
              {resenas.map((r) => (
                <div key={r.id} className="tarjeta p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rosa-100 text-xs font-bold text-rosa">
                        {(r.nombre_cliente || "?")[0]?.toUpperCase()}
                      </span>
                      <div>
                        <p className="text-sm font-semibold">{r.nombre_cliente || "Cliente"}</p>
                        <Estrellas valor={r.calificacion} tamano="xs" />
                      </div>
                    </div>
                    <span className="text-xs text-tinta-suave">{fechaCorta(r.fecha)}</span>
                  </div>
                  {r.comentario && <p className="mt-2 text-sm text-tinta">{r.comentario}</p>}
                </div>
              ))}
              {hayMas && (
                <div className="text-center">
                  <button onClick={verMas} disabled={cargando} className="btn-contorno">
                    {cargando ? "Cargando…" : "Ver más reseñas"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
