"use client";

import { useCallback, useEffect, useState } from "react";
import { cop, fechaHora } from "@/lib/formato";

interface Turno {
  id: number;
  sucursal_id: number;
  estado: string;
  abierto_en: string;
  base_inicial: number;
}
interface Resumen {
  turno: Turno;
  ventas_totales: number;
  por_metodo_pago: { metodo_pago: string; pagos: number; total: number }[];
  efectivo_recibido: number;
  efectivo_esperado_hasta_ahora: number;
}
interface Sucursal {
  id: number;
  nombre: string;
}

export default function Caja({ debeElegirSucursal }: { debeElegirSucursal: boolean }) {
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accionando, setAccionando] = useState(false);

  // Apertura
  const [base, setBase] = useState("");
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [sucursalElegida, setSucursalElegida] = useState<number | null>(null);
  const [notaApertura, setNotaApertura] = useState("");

  // Cierre
  const [contado, setContado] = useState("");
  const [notaCierre, setNotaCierre] = useState("");
  const [cierreHecho, setCierreHecho] = useState<any | null>(null);

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const r = await fetch("/api/caja");
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar la caja");
      setResumen(data.turno);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    if (!debeElegirSucursal) return;
    (async () => {
      const r = await fetch("/api/pos/sucursales");
      const data = await r.json();
      if (r.ok) {
        setSucursales(data.sucursales || []);
        if ((data.sucursales || []).length === 1) setSucursalElegida(data.sucursales[0].id);
      }
    })().catch(() => {});
  }, [debeElegirSucursal]);

  async function abrir() {
    setError(null);
    const baseNum = Number(base.replace(/[^\d]/g, ""));
    if (debeElegirSucursal && sucursalElegida == null) {
      setError("Elige la sucursal de la caja.");
      return;
    }
    setAccionando(true);
    try {
      const r = await fetch("/api/caja/abrir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base_inicial: baseNum || 0, id_sucursal: sucursalElegida, notas: notaApertura.trim() || null }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo abrir la caja");
      setBase("");
      setNotaApertura("");
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setAccionando(false);
    }
  }

  async function cerrar() {
    setError(null);
    const contadoNum = Number(contado.replace(/[^\d]/g, ""));
    setAccionando(true);
    try {
      const r = await fetch("/api/caja/cerrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ efectivo_contado: contadoNum || 0, notas: notaCierre.trim() || null }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cerrar la caja");
      setCierreHecho(data.cierre);
      setResumen(null);
      setContado("");
      setNotaCierre("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setAccionando(false);
    }
  }

  if (cargando) {
    return <div className="p-6 text-sm text-tinta-suave">Cargando…</div>;
  }

  // Resumen de cierre recién hecho
  if (cierreHecho) {
    const t = cierreHecho.turno;
    const dif = Number(t.diferencia);
    return (
      <div className="mx-auto max-w-md p-6">
        <div className="tarjeta p-6 text-center">
          <h1 className="text-xl font-bold">Caja cerrada</h1>
          <div className="mt-4 space-y-1 rounded-lg bg-panel p-4 text-left text-sm">
            <Fila etiqueta="Base inicial" valor={cop(t.base_inicial)} />
            <Fila etiqueta="Efectivo esperado" valor={cop(t.efectivo_esperado)} />
            <Fila etiqueta="Efectivo contado" valor={cop(t.efectivo_contado)} />
            <div className="mt-2 border-t border-borde pt-2">
              <Fila
                etiqueta="Diferencia"
                valor={`${dif > 0 ? "+" : ""}${cop(dif)}`}
                clase={dif === 0 ? "text-ok" : "text-marca-600"}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-tinta-suave">
            {dif === 0 ? "La caja cuadró exactamente." : dif < 0 ? "Faltó efectivo." : "Sobró efectivo."}
          </p>
          <button onClick={() => setCierreHecho(null)} className="btn-marca mt-5 w-full">
            Entendido
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg p-6">
      <h1 className="mb-4 text-2xl font-bold">Caja</h1>
      {error && <div className="mb-4 rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</div>}

      {!resumen ? (
        // --- Sin caja abierta: formulario de apertura ---
        <div className="tarjeta p-6">
          <p className="mb-4 text-sm text-tinta-suave">No tienes una caja abierta. Ábrela para empezar a vender.</p>
          {debeElegirSucursal && (
            <div className="mb-3">
              <label className="etiqueta" htmlFor="suc-caja">Sucursal</label>
              <select
                id="suc-caja"
                className="campo"
                value={sucursalElegida ?? ""}
                onChange={(e) => setSucursalElegida(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Elige una sucursal…</option>
                {sucursales.map((s) => (
                  <option key={s.id} value={s.id}>{s.nombre}</option>
                ))}
              </select>
            </div>
          )}
          <div className="mb-3">
            <label className="etiqueta" htmlFor="base">Base de efectivo</label>
            <input id="base" inputMode="numeric" className="campo text-lg" placeholder="$0" value={base} onChange={(e) => setBase(e.target.value)} />
            <p className="mt-1 text-xs text-tinta-suave">El efectivo con el que arranca la caja.</p>
          </div>
          <div className="mb-4">
            <label className="etiqueta" htmlFor="nota-ap">Nota (opcional)</label>
            <input id="nota-ap" className="campo" value={notaApertura} onChange={(e) => setNotaApertura(e.target.value)} />
          </div>
          <button onClick={abrir} disabled={accionando} className="btn-marca w-full py-3">
            {accionando ? "Abriendo…" : "Abrir caja"}
          </button>
        </div>
      ) : (
        // --- Caja abierta: resumen + cierre ---
        <>
          <div className="tarjeta mb-4 p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="font-semibold">Turno abierto</p>
                <p className="text-xs text-tinta-suave">Desde {fechaHora(resumen.turno.abierto_en)}</p>
              </div>
              <button onClick={cargar} className="btn-plano text-sm">Actualizar</button>
            </div>

            <div className="space-y-1 rounded-lg bg-panel p-4 text-sm">
              <Fila etiqueta="Base inicial" valor={cop(resumen.turno.base_inicial)} />
              <Fila etiqueta="Ventas del turno" valor={cop(resumen.ventas_totales)} />
              <Fila etiqueta="Efectivo recibido" valor={cop(resumen.efectivo_recibido)} />
              <div className="mt-2 border-t border-borde pt-2">
                <Fila etiqueta="Efectivo esperado en caja" valor={cop(resumen.efectivo_esperado_hasta_ahora)} fuerte />
              </div>
            </div>

            {resumen.por_metodo_pago.length > 0 && (
              <div className="mt-4">
                <p className="etiqueta">Por método de pago</p>
                <ul className="space-y-1 text-sm">
                  {resumen.por_metodo_pago.map((m) => (
                    <li key={m.metodo_pago} className="flex justify-between text-tinta-suave">
                      <span>{m.metodo_pago} ({m.pagos})</span>
                      <span className="font-medium text-tinta">{cop(m.total)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="tarjeta p-6">
            <p className="mb-3 font-semibold">Cerrar caja</p>
            <div className="mb-3">
              <label className="etiqueta" htmlFor="contado">¿Cuánto efectivo hay en la caja?</label>
              <input id="contado" inputMode="numeric" className="campo text-lg" placeholder={cop(resumen.efectivo_esperado_hasta_ahora)} value={contado} onChange={(e) => setContado(e.target.value)} />
            </div>
            <div className="mb-4">
              <label className="etiqueta" htmlFor="nota-ci">Nota (opcional)</label>
              <input id="nota-ci" className="campo" value={notaCierre} onChange={(e) => setNotaCierre(e.target.value)} />
            </div>
            <button onClick={cerrar} disabled={accionando} className="btn-marca w-full py-3">
              {accionando ? "Cerrando…" : "Cerrar caja"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Fila({ etiqueta, valor, fuerte, clase }: { etiqueta: string; valor: string; fuerte?: boolean; clase?: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-tinta-suave">{etiqueta}</span>
      <span className={`${fuerte ? "font-bold" : "font-semibold"} ${clase || ""}`}>{valor}</span>
    </div>
  );
}
