"use client";

import { useCallback, useEffect, useState } from "react";
import { cop, fechaHora } from "@/lib/formato";
import ModalPago from "./ModalPago";

interface EmpleadoLite { id: number; nombre: string; cargo: string }
interface Pago {
  id: number;
  empleado_id: number;
  periodo: string;
  salario_base: number;
  auxilio_transporte: number;
  aporte_salud: number;
  aporte_pension: number;
  monto_neto: number;
  fecha_pago: string;
  numero_comprobante_dian: string | null;
  estado_dian: string | null;
  error_dian: string | null;
  registrado_finanzas: boolean;
}
interface Resumen {
  periodo: string;
  pagos: number;
  total_devengado: number;
  total_deducciones: number;
  total_neto: number;
  sin_comprobante_dian: number;
}

function periodoActual(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const COLOR_ESTADO: Record<string, string> = {
  EMITIDO: "bg-green-100 text-green-700",
  SIMULADO: "bg-blue-100 text-blue-700",
  ERROR: "bg-marca-50 text-marca-600",
  PENDIENTE: "bg-amber-100 text-amber-800",
};

export default function Nomina() {
  const [periodo, setPeriodo] = useState(periodoActual());
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [empleados, setEmpleados] = useState<EmpleadoLite[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);

  // Empleados activos para el selector del modal (nombre completo + cargo).
  useEffect(() => {
    (async () => {
      const r = await fetch("/api/empleados?activo=true");
      const data = await r.json();
      if (r.ok) {
        setEmpleados(
          (data.empleados || []).map((e: { id: number; nombres: string; apellidos: string; cargo: string }) => ({
            id: e.id,
            nombre: `${e.nombres} ${e.apellidos}`,
            cargo: e.cargo,
          })),
        );
      }
    })().catch(() => {});
  }, []);

  const nombreEmpleado = (id: number) => empleados.find((e) => e.id === id)?.nombre || `Empleado #${id}`;

  const cargar = useCallback(async () => {
    if (!/^\d{4}-\d{2}$/.test(periodo)) {
      setError("El periodo debe ser AAAA-MM.");
      return;
    }
    setCargando(true);
    setError(null);
    try {
      const [rp, rr] = await Promise.all([
        fetch(`/api/nomina/pagos?periodo=${periodo}`),
        fetch(`/api/nomina/resumen/${periodo}`),
      ]);
      const dp = await rp.json();
      const dr = await rr.json();
      if (!rp.ok) throw new Error(dp.error || "No se pudieron cargar los pagos");
      setPagos(dp.pagos || []);
      setResumen(rr.ok ? dr.resumen : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [periodo]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function reintentar(pago: Pago) {
    try {
      const r = await fetch(`/api/nomina/pagos/${pago.id}/reintentar`, { method: "POST" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo reintentar");
      cargar();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    }
  }

  function descargar(pago: Pago, formato: "pdf" | "xml") {
    window.open(`/api/nomina/pagos/${pago.id}/comprobante?formato=${formato}`, "_blank");
  }

  return (
    <div className="p-4 lg:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Nómina</h1>
        <button onClick={() => setNuevo(true)} className="btn-marca text-sm">Registrar pago</button>
      </div>

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="etiqueta" htmlFor="periodo">Periodo (AAAA-MM)</label>
          <input id="periodo" className="campo w-40" placeholder="2026-10" value={periodo} onChange={(e) => setPeriodo(e.target.value)} />
        </div>
        <button onClick={cargar} className="btn-plano">Ver</button>
      </div>

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && (
        <div className="space-y-6">
          {/* Resumen del periodo */}
          {resumen && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="tarjeta p-4">
                <p className="text-xs uppercase text-tinta-suave">Pagos</p>
                <p className="text-2xl font-bold">{resumen.pagos}</p>
              </div>
              <div className="tarjeta p-4">
                <p className="text-xs uppercase text-tinta-suave">Devengado</p>
                <p className="text-2xl font-bold">{cop(resumen.total_devengado)}</p>
              </div>
              <div className="tarjeta p-4">
                <p className="text-xs uppercase text-tinta-suave">Deducciones</p>
                <p className="text-2xl font-bold text-marca-600">{cop(resumen.total_deducciones)}</p>
              </div>
              <div className="tarjeta p-4">
                <p className="text-xs uppercase text-tinta-suave">Neto pagado</p>
                <p className="text-2xl font-bold text-ok">{cop(resumen.total_neto)}</p>
              </div>
            </div>
          )}

          {resumen && resumen.sin_comprobante_dian > 0 && (
            <div className="rounded-lg border border-alerta/40 bg-amber-50 px-4 py-2 text-sm text-alerta">
              {resumen.sin_comprobante_dian} pago(s) sin comprobante DIAN. Usa “Reintentar” para completarlos.
            </div>
          )}

          {/* Tabla de pagos */}
          <div className="tarjeta p-5">
            {pagos.length === 0 ? (
              <p className="py-8 text-center text-sm text-tinta-suave">No hay pagos registrados en este periodo.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                      <th className="py-2 pr-4">Empleado</th>
                      <th className="py-2 pr-4">Pagado</th>
                      <th className="py-2 pr-4 text-right">Neto</th>
                      <th className="py-2 pr-4">DIAN</th>
                      <th className="py-2 pr-4"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagos.map((p) => (
                      <tr key={p.id} className="border-b border-borde">
                        <td className="py-2 pr-4 font-medium">{nombreEmpleado(p.empleado_id)}</td>
                        <td className="py-2 pr-4 text-tinta-suave">{fechaHora(p.fecha_pago)}</td>
                        <td className="py-2 pr-4 text-right font-semibold">{cop(p.monto_neto)}</td>
                        <td className="py-2 pr-4">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_ESTADO[p.estado_dian || "PENDIENTE"] || "bg-crema text-tinta-suave"}`}>
                            {p.estado_dian || "PENDIENTE"}
                          </span>
                          {p.error_dian && <span className="block text-xs text-marca-600">{p.error_dian}</span>}
                        </td>
                        <td className="py-2 pr-4 text-right">
                          <div className="flex justify-end gap-2">
                            {p.numero_comprobante_dian ? (
                              <>
                                <button onClick={() => descargar(p, "pdf")} className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca">PDF</button>
                                <button onClick={() => descargar(p, "xml")} className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca">XML</button>
                              </>
                            ) : (
                              <button onClick={() => reintentar(p)} className="rounded-md border border-borde px-2 py-1 text-xs text-marca-600 hover:border-marca">
                                Reintentar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {nuevo && (
        <ModalPago
          empleados={empleados}
          periodoInicial={periodo}
          onCerrar={() => setNuevo(false)}
          onHecho={() => { setNuevo(false); cargar(); }}
        />
      )}
    </div>
  );
}
