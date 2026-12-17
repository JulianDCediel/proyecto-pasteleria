"use client";

import { useState } from "react";
import { cop } from "@/lib/formato";

interface EmpleadoLite { id: number; nombre: string; cargo: string }
interface Calculo {
  empleado_id: number;
  periodo: string;
  salario_base: number;
  auxilio_transporte: number;
  aporte_salud: number;
  aporte_pension: number;
  total_devengado: number;
  total_deducciones: number;
  monto_neto: number;
}

interface Props {
  empleados: EmpleadoLite[];
  periodoInicial: string; // AAAA-MM
  onCerrar: () => void;
  onHecho: () => void;
}

// Registra un pago de nómina. Primero muestra la vista previa calculada por el backend y luego confirma.
export default function ModalPago({ empleados, periodoInicial, onCerrar, onHecho }: Props) {
  const [empleadoId, setEmpleadoId] = useState("");
  const [periodo, setPeriodo] = useState(periodoInicial);
  const [calculo, setCalculo] = useState<Calculo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const periodoValido = /^\d{4}-\d{2}$/.test(periodo);

  async function previsualizar() {
    setError(null);
    setCalculo(null);
    if (!empleadoId) return setError("Elige el empleado.");
    if (!periodoValido) return setError("El periodo debe ser AAAA-MM (ej: 2026-10).");
    setCalculando(true);
    try {
      const r = await fetch("/api/nomina/calcular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empleado_id: Number(empleadoId), periodo }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo calcular");
      setCalculo(data.calculo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCalculando(false);
    }
  }

  async function registrar() {
    setError(null);
    setGuardando(true);
    try {
      const r = await fetch("/api/nomina/pagos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empleado_id: Number(empleadoId), periodo }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo registrar");
      onHecho();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setGuardando(false);
    }
  }

  const Fila = ({ etiqueta, valor, resta }: { etiqueta: string; valor: number; resta?: boolean }) => (
    <div className="flex justify-between py-1 text-sm">
      <span className="text-tinta-suave">{etiqueta}</span>
      <span className={resta ? "text-marca-600" : ""}>{resta ? "−" : ""}{cop(valor)}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={calculando || guardando ? undefined : onCerrar} />
      <div className="relative w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold">Registrar pago de nómina</h3>
        <div className="space-y-3">
          <div>
            <label className="etiqueta">Empleado</label>
            <select
              className="campo"
              value={empleadoId}
              onChange={(e) => { setEmpleadoId(e.target.value); setCalculo(null); }}
            >
              <option value="">Elegir empleado…</option>
              {empleados.map((e) => (
                <option key={e.id} value={e.id}>{e.nombre} · {e.cargo}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="etiqueta">Periodo (AAAA-MM)</label>
            <input
              className="campo"
              placeholder="2026-10"
              value={periodo}
              onChange={(e) => { setPeriodo(e.target.value); setCalculo(null); }}
            />
          </div>

          {calculo && (
            <div className="rounded-lg border border-borde p-3">
              <p className="mb-1 text-xs font-semibold uppercase text-tinta-suave">Vista previa</p>
              <Fila etiqueta="Salario base" valor={calculo.salario_base} />
              <Fila etiqueta="Auxilio de transporte" valor={calculo.auxilio_transporte} />
              <Fila etiqueta="Aporte salud" valor={calculo.aporte_salud} resta />
              <Fila etiqueta="Aporte pensión" valor={calculo.aporte_pension} resta />
              <div className="mt-2 flex justify-between border-t border-borde pt-2 font-bold">
                <span>Neto a pagar</span>
                <span className="text-marca">{cop(calculo.monto_neto)}</span>
              </div>
            </div>
          )}

          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>

        <div className="mt-5 flex gap-2">
          <button onClick={onCerrar} disabled={calculando || guardando} className="btn-plano flex-1">Cancelar</button>
          {!calculo ? (
            <button onClick={previsualizar} disabled={calculando} className="btn-marca flex-1">
              {calculando ? "Calculando…" : "Calcular"}
            </button>
          ) : (
            <button onClick={registrar} disabled={guardando} className="btn-marca flex-1">
              {guardando ? "Registrando…" : "Confirmar pago"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
