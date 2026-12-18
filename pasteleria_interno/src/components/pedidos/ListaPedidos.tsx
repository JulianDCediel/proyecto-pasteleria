"use client";

import { useCallback, useEffect, useState } from "react";
import { cop, fechaHora } from "@/lib/formato";
import type { Pedido, ListaPedidos as Lista } from "./tipos";
import { ESTADO_PAGO, ESTADO_PREP, ESTADO_LOG, Badge } from "./estados";
import DetallePedido from "./DetallePedido";

type Filtro = "activos" | "por_cobrar" | "por_entregar" | "entregados" | "todos";

const FILTROS: { clave: Filtro; texto: string; query: Record<string, string> }[] = [
  { clave: "activos", texto: "Activos", query: { estado_logistico: "PENDIENTE_RECOGIDA" } },
  { clave: "por_cobrar", texto: "Con saldo", query: { estado_pago: "ABONADO" } },
  { clave: "por_entregar", texto: "Listos", query: { estado_preparacion: "LISTO", estado_logistico: "PENDIENTE_RECOGIDA" } },
  { clave: "entregados", texto: "Entregados", query: { estado_logistico: "ENTREGADO" } },
  { clave: "todos", texto: "Todos", query: {} },
];

export default function ListaPedidos({ puedeOperar }: { puedeOperar: boolean }) {
  const [filtro, setFiltro] = useState<Filtro>("activos");
  const [lista, setLista] = useState<Lista | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seleccionado, setSeleccionado] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    const def = FILTROS.find((f) => f.clave === filtro)!;
    const params = new URLSearchParams({ ...def.query, limit: "50" });
    try {
      const r = await fetch(`/api/pedidos?${params.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudieron cargar los pedidos");
      setLista(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [filtro]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="flex h-screen flex-col lg:flex-row">
      <section className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-2xl font-bold">Pedidos</h1>
          <button onClick={cargar} className="btn-plano text-sm">Actualizar</button>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <button
              key={f.clave}
              onClick={() => setFiltro(f.clave)}
              className={`rounded-full px-3 py-1 text-sm font-medium transition ${
                filtro === f.clave ? "bg-tinta text-white" : "border border-borde bg-white text-tinta hover:border-marca"
              }`}
            >
              {f.texto}
            </button>
          ))}
        </div>

        {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
        {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

        {!cargando && lista && (
          <>
            {lista.items.length === 0 ? (
              <p className="py-10 text-center text-sm text-tinta-suave">No hay pedidos en esta vista.</p>
            ) : (
              <ul className="space-y-2">
                {lista.items.map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => setSeleccionado(p.id)}
                      className={`w-full rounded-xl border p-4 text-left transition hover:border-marca ${
                        seleccionado === p.id ? "border-marca bg-marca-50" : "border-borde bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold">Pedido #{p.id}</p>
                          <p className="text-xs text-tinta-suave">
                            {p.origen === "ECOMMERCE" ? "Web" : "Mostrador"} · {fechaHora(p.fecha_creacion)}
                          </p>
                        </div>
                        <span className="whitespace-nowrap text-right font-bold">{cop(p.total_a_pagar)}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge info={ESTADO_PAGO[p.estado_pago]} />
                        {/* Estado en cocina: solo mientras no se ha entregado (después ya no aporta) */}
                        {!p.anulado && p.estado_logistico !== "ENTREGADO" && <Badge info={ESTADO_PREP[p.estado_preparacion]} />}
                        <Badge info={ESTADO_LOG[p.estado_logistico]} />
                        {p.saldo_pendiente > 0 && !p.anulado && (
                          <span className="rounded-full bg-alerta/10 px-2 py-0.5 text-xs font-semibold text-alerta">
                            Saldo {cop(p.saldo_pendiente)}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {lista.total > lista.items.length && (
              <p className="mt-4 text-center text-xs text-tinta-suave">
                Mostrando {lista.items.length} de {lista.total}. Afina con los filtros.
              </p>
            )}
          </>
        )}
      </section>

      {seleccionado != null && (
        <DetallePedido
          pedidoId={seleccionado}
          puedeOperar={puedeOperar}
          onCerrar={() => setSeleccionado(null)}
          onCambio={() => {
            cargar();
          }}
        />
      )}
    </div>
  );
}
