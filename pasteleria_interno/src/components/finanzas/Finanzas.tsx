"use client";

import { useCallback, useEffect, useState } from "react";
import { cop, fechaHora } from "@/lib/formato";
import ModalMovimiento from "./ModalMovimiento";

interface Sucursal { id: number; nombre: string }

interface Resumen { total_ingresos: number; total_egresos: number; balance_neto: number }
interface FilaCategoria { tipo: string; categoria: string; total: number; movimientos: number }
interface FilaSucursal { sucursal_id: number | null; ingresos: number; egresos: number; balance: number }
interface Movimiento {
  id: number;
  tipo: string;
  categoria: string;
  monto: number;
  fecha: string;
  descripcion: string | null;
  sucursal_id: number | null;
  metodo_pago: string | null;
  anulada: boolean;
  reversa_de: number | null;
  motivo_anulacion: string | null;
}

type Pestana = "resumen" | "movimientos";

function hoyISO(diasExtra = 0): string {
  const d = new Date(Date.now() + diasExtra * 86400000 - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

export default function Finanzas({ puedeReversar }: { puedeReversar: boolean }) {
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [desde, setDesde] = useState(hoyISO(-30));
  const [hasta, setHasta] = useState(hoyISO());
  const [sucursal, setSucursal] = useState("");
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);

  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [porCategoria, setPorCategoria] = useState<FilaCategoria[]>([]);
  const [porSucursal, setPorSucursal] = useState<FilaSucursal[]>([]);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/sucursales");
      const data = await r.json();
      if (r.ok) setSucursales(data.sucursales || []);
    })().catch(() => {});
  }, []);

  const nombreSucursal = useCallback(
    (id: number | null) => (id == null ? "General" : sucursales.find((s) => s.id === id)?.nombre || `Sucursal ${id}`),
    [sucursales],
  );

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    const qs = new URLSearchParams();
    qs.set("desde", `${desde}T00:00:00`);
    qs.set("hasta", `${hasta}T23:59:59`);
    if (sucursal) qs.set("sucursal_id", sucursal);
    try {
      if (pestana === "resumen") {
        const r = await fetch(`/api/finanzas/resumen?${qs.toString()}`);
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "No se pudo cargar el resumen");
        setResumen(data.resumen);
        setPorCategoria(data.porCategoria || []);
        setPorSucursal(data.porSucursal || []);
      } else {
        const r = await fetch(`/api/finanzas/movimientos?${qs.toString()}&incluir_anuladas=true`);
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "No se pudieron cargar los movimientos");
        setMovimientos(data.movimientos || []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [pestana, desde, hasta, sucursal]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function reversar(m: Movimiento) {
    const motivo = window.prompt("Motivo de la anulación:");
    if (!motivo || motivo.trim().length < 3) return;
    try {
      const r = await fetch(`/api/finanzas/movimientos/${m.id}/reversar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motivo: motivo.trim() }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo anular");
      cargar();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    }
  }

  function exportar() {
    const qs = new URLSearchParams();
    qs.set("desde", `${desde}T00:00:00`);
    qs.set("hasta", `${hasta}T23:59:59`);
    if (sucursal) qs.set("sucursal_id", sucursal);
    window.open(`/api/finanzas/exportar?${qs.toString()}`, "_blank");
  }

  const PESTANAS: { clave: Pestana; texto: string }[] = [
    { clave: "resumen", texto: "Resumen" },
    { clave: "movimientos", texto: "Movimientos" },
  ];

  return (
    <div className="p-4 lg:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Finanzas</h1>
        <div className="flex gap-2">
          <button onClick={exportar} className="btn-plano text-sm">Exportar CSV</button>
          <button onClick={() => setNuevo(true)} className="btn-marca text-sm">Nuevo movimiento</button>
        </div>
      </div>

      <div className="mb-4 flex gap-2">
        {PESTANAS.map((p) => (
          <button
            key={p.clave}
            onClick={() => setPestana(p.clave)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              pestana === p.clave ? "bg-tinta text-white" : "border border-borde text-tinta hover:border-marca"
            }`}
          >
            {p.texto}
          </button>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="etiqueta" htmlFor="desde">Desde</label>
          <input id="desde" type="date" className="campo" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="hasta">Hasta</label>
          <input id="hasta" type="date" className="campo" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="suc">Sucursal</label>
          <select id="suc" className="campo" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
            <option value="">Todas</option>
            {sucursales.map((s) => (
              <option key={s.id} value={s.id}>{s.nombre}</option>
            ))}
          </select>
        </div>
        <button onClick={cargar} className="btn-plano">Ver</button>
      </div>

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {/* -------------------- RESUMEN -------------------- */}
      {!cargando && !error && pestana === "resumen" && resumen && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="tarjeta p-4">
              <p className="text-xs uppercase text-tinta-suave">Ingresos</p>
              <p className="text-2xl font-bold text-ok">{cop(resumen.total_ingresos)}</p>
            </div>
            <div className="tarjeta p-4">
              <p className="text-xs uppercase text-tinta-suave">Egresos</p>
              <p className="text-2xl font-bold text-marca-600">{cop(resumen.total_egresos)}</p>
            </div>
            <div className="tarjeta p-4">
              <p className="text-xs uppercase text-tinta-suave">Balance</p>
              <p className={`text-2xl font-bold ${resumen.balance_neto >= 0 ? "text-ok" : "text-marca-600"}`}>
                {cop(resumen.balance_neto)}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="tarjeta p-5">
              <p className="mb-3 font-bold">Por categoría</p>
              {porCategoria.length === 0 ? (
                <p className="text-sm text-tinta-suave">Sin movimientos.</p>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {porCategoria.map((c) => (
                      <tr key={`${c.tipo}-${c.categoria}`} className="border-b border-borde last:border-0">
                        <td className="py-2">
                          <span className={`mr-2 rounded px-1.5 py-0.5 text-xs ${c.tipo === "INGRESO" ? "bg-green-100 text-green-700" : "bg-marca-50 text-marca-600"}`}>
                            {c.tipo === "INGRESO" ? "+" : "−"}
                          </span>
                          {c.categoria}
                        </td>
                        <td className="py-2 text-right text-tinta-suave">{c.movimientos}</td>
                        <td className="py-2 text-right font-semibold">{cop(c.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="tarjeta p-5">
              <p className="mb-3 font-bold">Por sucursal</p>
              {porSucursal.length === 0 ? (
                <p className="text-sm text-tinta-suave">Sin movimientos.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                      <th className="py-2 pr-4">Sucursal</th>
                      <th className="py-2 pr-4 text-right">Ingresos</th>
                      <th className="py-2 pr-4 text-right">Egresos</th>
                      <th className="py-2 pr-4 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {porSucursal.map((s) => (
                      <tr key={String(s.sucursal_id)} className="border-b border-borde last:border-0">
                        <td className="py-2 pr-4">{nombreSucursal(s.sucursal_id)}</td>
                        <td className="py-2 pr-4 text-right text-ok">{cop(s.ingresos)}</td>
                        <td className="py-2 pr-4 text-right text-marca-600">{cop(s.egresos)}</td>
                        <td className={`py-2 pr-4 text-right font-semibold ${s.balance >= 0 ? "" : "text-marca-600"}`}>{cop(s.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* -------------------- MOVIMIENTOS -------------------- */}
      {!cargando && !error && pestana === "movimientos" && (
        <div className="tarjeta p-5">
          {movimientos.length === 0 ? (
            <p className="py-8 text-center text-sm text-tinta-suave">Sin movimientos en el periodo.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                    <th className="py-2 pr-4">Fecha</th>
                    <th className="py-2 pr-4">Categoría</th>
                    <th className="py-2 pr-4">Sucursal</th>
                    <th className="py-2 pr-4 text-right">Monto</th>
                    <th className="py-2 pr-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {movimientos.map((m) => (
                    <tr key={m.id} className={`border-b border-borde ${m.anulada ? "opacity-50" : ""}`}>
                      <td className="py-2 pr-4 text-tinta-suave">{fechaHora(m.fecha)}</td>
                      <td className="py-2 pr-4">
                        <span className="font-medium">{m.categoria}</span>
                        {m.descripcion && <span className="block text-xs text-tinta-suave">{m.descripcion}</span>}
                        {m.anulada && <span className="block text-xs text-marca-600">Anulada: {m.motivo_anulacion}</span>}
                        {m.reversa_de && <span className="block text-xs text-tinta-suave">Contra-asiento de #{m.reversa_de}</span>}
                      </td>
                      <td className="py-2 pr-4 text-tinta-suave">{nombreSucursal(m.sucursal_id)}</td>
                      <td className={`py-2 pr-4 text-right font-semibold ${m.tipo === "INGRESO" ? "text-ok" : "text-marca-600"}`}>
                        {m.tipo === "INGRESO" ? "+" : "−"}{cop(m.monto)}
                      </td>
                      <td className="py-2 pr-4 text-right">
                        {puedeReversar && !m.anulada && !m.reversa_de && (
                          <button onClick={() => reversar(m)} className="rounded-md border border-borde px-2 py-1 text-xs text-marca-600 hover:border-marca">
                            Anular
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {nuevo && (
        <ModalMovimiento
          sucursales={sucursales}
          onCerrar={() => setNuevo(false)}
          onHecho={() => { setNuevo(false); cargar(); }}
        />
      )}
    </div>
  );
}
