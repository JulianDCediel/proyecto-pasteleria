"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { cop, fechaHora } from "@/lib/formato";

interface Fila {
  presentacion_id: number;
  producto_id: number;
  producto: string;
  presentacion: string;
  precio: number;
  cantidad: number;
}
interface Movimiento {
  id: number;
  nombre: string;
  tipo: "PRODUCCION" | "VENTA" | "DEVOLUCION" | "MERMA" | string;
  cantidad: number;
  saldo_resultante: number;
  referencia: string | null;
  nota: string | null;
  fecha: string;
}
interface Sucursal { id: number; nombre: string }

const ETIQUETA_TIPO: Record<string, { texto: string; clase: string }> = {
  PRODUCCION: { texto: "Producción", clase: "bg-green-100 text-green-800" },
  VENTA: { texto: "Venta", clase: "bg-blue-100 text-blue-800" },
  DEVOLUCION: { texto: "Devolución", clase: "bg-slate-100 text-slate-700" },
  MERMA: { texto: "Merma", clase: "bg-red-100 text-red-700" },
};

type Accion = { tipo: "producir" | "merma"; fila: Fila } | null;

export default function Vitrina({ sucursalFija, puedeProducir }: { sucursalFija: number | null; puedeProducir: boolean }) {
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [sucursal, setSucursal] = useState<number | null>(sucursalFija);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [movs, setMovs] = useState<Movimiento[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [soloConStock, setSoloConStock] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accion, setAccion] = useState<Accion>(null);

  useEffect(() => {
    if (sucursalFija != null) return;
    (async () => {
      const r = await fetch("/api/sucursales");
      const data = await r.json();
      if (r.ok) {
        setSucursales(data.sucursales || []);
        if ((data.sucursales || []).length >= 1) setSucursal((s) => s ?? data.sucursales[0].id);
      }
    })().catch(() => {});
  }, [sucursalFija]);

  const cargar = useCallback(async () => {
    if (sucursal == null) return;
    setCargando(true);
    setError(null);
    try {
      const [rv, rm] = await Promise.all([
        fetch(`/api/vitrina?sucursal_id=${sucursal}`),
        fetch(`/api/vitrina/movimientos?sucursal_id=${sucursal}&limit=40`),
      ]);
      const dv = await rv.json();
      const dm = await rm.json();
      if (!rv.ok) throw new Error(dv.error || "No se pudo cargar la vitrina");
      setFilas(dv.vitrina || []);
      setMovs(rm.ok ? dm.movimientos || [] : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [sucursal]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return filas.filter(
      (f) => (!soloConStock || f.cantidad > 0) && (!q || `${f.producto} ${f.presentacion}`.toLowerCase().includes(q)),
    );
  }, [filas, busqueda, soloConStock]);

  const totalUnidades = filas.reduce((s, f) => s + f.cantidad, 0);
  const valorVitrina = filas.reduce((s, f) => s + f.cantidad * f.precio, 0);

  return (
    <div className="p-4 lg:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Vitrina</h1>
          <p className="text-sm text-tinta-suave">
            Productos ya hechos para venta inmediata. En el POS, &quot;Para hoy&quot; vende de aquí; lo que no hay se vende como encargo.
          </p>
        </div>
        {sucursalFija == null && (
          <select className="campo w-56" value={sucursal ?? ""} onChange={(e) => setSucursal(Number(e.target.value))}>
            {sucursales.map((s) => (
              <option key={s.id} value={s.id}>{s.nombre}</option>
            ))}
          </select>
        )}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Indicador titulo="Unidades en vitrina" valor={String(totalUnidades)} />
        <Indicador titulo="Productos con unidades" valor={String(filas.filter((f) => f.cantidad > 0).length)} />
        <Indicador titulo="Valor a precio de venta" valor={cop(valorVitrina)} />
      </div>

      {error && <div className="tarjeta mb-4 p-3 text-sm text-error">{error}</div>}

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="tarjeta overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-borde p-3">
            <input className="campo max-w-xs" type="search" placeholder="Buscar producto…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={soloConStock} onChange={(e) => setSoloConStock(e.target.checked)} />
              Solo con unidades
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-panel text-left text-xs uppercase text-tinta-suave">
                <tr>
                  <th className="px-3 py-2">Producto</th>
                  <th className="px-3 py-2 text-right">Precio</th>
                  <th className="px-3 py-2 text-center">En vitrina</th>
                  <th className="px-3 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borde">
                {visibles.map((f) => (
                  <tr key={f.presentacion_id}>
                    <td className="px-3 py-2">
                      <p className="font-medium">{f.producto}</p>
                      <p className="text-xs text-tinta-suave">{f.presentacion}</p>
                    </td>
                    <td className="px-3 py-2 text-right">{cop(f.precio)}</td>
                    <td className="px-3 py-2 text-center">
                      <span className={`inline-block min-w-10 rounded-md px-2 py-0.5 font-bold ${f.cantidad > 0 ? "bg-green-100 text-green-800" : "bg-panel text-tinta-suave"}`}>
                        {f.cantidad}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-1.5">
                        {puedeProducir && (
                          <button className="btn-marca px-3 py-1 text-xs" onClick={() => setAccion({ tipo: "producir", fila: f })}>
                            + Producir
                          </button>
                        )}
                        <button
                          className="btn-plano px-3 py-1 text-xs"
                          disabled={f.cantidad === 0}
                          onClick={() => setAccion({ tipo: "merma", fila: f })}
                        >
                          Merma
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!cargando && visibles.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-tinta-suave">No hay productos para mostrar.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {cargando && <p className="p-3 text-sm text-tinta-suave">Cargando…</p>}
        </div>

        <div className="tarjeta p-4">
          <h2 className="mb-3 font-semibold">Últimos movimientos</h2>
          <ul className="space-y-2 text-sm">
            {movs.map((m) => (
              <li key={m.id} className="flex items-start justify-between gap-2 border-b border-borde pb-2 last:border-0">
                <div>
                  <span className={`mr-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${ETIQUETA_TIPO[m.tipo]?.clase || "bg-panel"}`}>
                    {ETIQUETA_TIPO[m.tipo]?.texto || m.tipo}
                  </span>
                  <span className="font-medium">{m.nombre}</span>
                  <p className="text-xs text-tinta-suave">
                    {fechaHora(m.fecha)}
                    {m.referencia?.startsWith("pedido:") ? ` · Pedido #${m.referencia.slice(7)}` : ""}
                    {m.nota ? ` · ${m.nota}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`font-bold ${m.cantidad > 0 ? "text-ok" : "text-error"}`}>{m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}</p>
                  <p className="text-xs text-tinta-suave">quedan {m.saldo_resultante}</p>
                </div>
              </li>
            ))}
            {movs.length === 0 && <li className="text-tinta-suave">Sin movimientos todavía.</li>}
          </ul>
        </div>
      </div>

      {accion && sucursal != null && (
        <ModalMovimiento
          accion={accion}
          sucursal={sucursal}
          onCerrar={() => setAccion(null)}
          onListo={() => {
            setAccion(null);
            cargar();
          }}
        />
      )}
    </div>
  );
}

function Indicador({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="tarjeta p-4">
      <p className="text-xs uppercase tracking-wide text-tinta-suave">{titulo}</p>
      <p className="mt-1 text-2xl font-bold">{valor}</p>
    </div>
  );
}

function ModalMovimiento({
  accion,
  sucursal,
  onCerrar,
  onListo,
}: {
  accion: NonNullable<Accion>;
  sucursal: number;
  onCerrar: () => void;
  onListo: () => void;
}) {
  const esProducir = accion.tipo === "producir";
  const [cantidad, setCantidad] = useState(1);
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const max = esProducir ? 1000 : accion.fila.cantidad;

  async function guardar() {
    if (cantidad < 1 || cantidad > max) return setError(esProducir ? "Cantidad inválida" : `Máximo ${max}`);
    if (!esProducir && !nota.trim()) return setError("Indica el motivo de la merma (ej. se dañó, venció).");
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch(`/api/vitrina/${accion.tipo}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          presentacion_id: accion.fila.presentacion_id,
          sucursal_id: sucursal,
          cantidad,
          nota: nota.trim() || null,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo guardar");
      onListo();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={enviando ? undefined : onCerrar} />
      <div className="relative w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
        <h3 className="text-lg font-bold">{esProducir ? "Cargar a vitrina" : "Registrar merma"}</h3>
        <p className="text-sm text-tinta-suave">
          {accion.fila.producto} · {accion.fila.presentacion} — hay {accion.fila.cantidad}
        </p>

        <label className="etiqueta mt-4">{esProducir ? "¿Cuántas unidades hiciste?" : "¿Cuántas salen?"}</label>
        <div className="flex items-center gap-3">
          <button className="h-10 w-10 rounded-lg border border-borde text-lg font-bold" onClick={() => setCantidad((c) => Math.max(1, c - 1))}>−</button>
          <input
            className="campo w-20 text-center text-lg font-semibold"
            inputMode="numeric"
            value={cantidad}
            onChange={(e) => setCantidad(Math.max(0, Number(e.target.value.replace(/\D/g, "")) || 0))}
          />
          <button className="h-10 w-10 rounded-lg border border-borde text-lg font-bold" onClick={() => setCantidad((c) => Math.min(max, c + 1))}>+</button>
        </div>

        <label className="etiqueta mt-4">{esProducir ? "Nota (opcional)" : "Motivo"}</label>
        <input
          className="campo"
          placeholder={esProducir ? "Ej. horneada de la mañana" : "Ej. se dañó, venció, degustación"}
          value={nota}
          maxLength={300}
          onChange={(e) => setNota(e.target.value)}
        />

        <p className="mt-3 rounded-lg bg-panel px-3 py-2 text-xs text-tinta-suave">
          {esProducir
            ? "Se descuentan del inventario los insumos de la receta para estas unidades."
            : "Las unidades salen de la vitrina. Los insumos no vuelven al inventario (ya se usaron)."}
        </p>

        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-error">{error}</p>}

        <div className="mt-4 flex gap-2">
          <button className="btn-plano flex-1" onClick={onCerrar} disabled={enviando}>Cancelar</button>
          <button className={`flex-1 ${esProducir ? "btn-marca" : "btn bg-error text-white hover:opacity-90"}`} onClick={guardar} disabled={enviando}>
            {enviando ? "Guardando…" : esProducir ? `Cargar ${cantidad}` : `Sacar ${cantidad}`}
          </button>
        </div>
      </div>
    </div>
  );
}
