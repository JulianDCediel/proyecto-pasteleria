"use client";

import { useCallback, useEffect, useState } from "react";
import { soloFecha } from "@/lib/formato";
import type { Sucursal, DiaNoLaborable } from "./tipos";
import ModalSucursal from "./ModalSucursal";

const NOMBRE_DIA: Record<string, string> = { "0": "Lun", "1": "Mar", "2": "Mié", "3": "Jue", "4": "Vie", "5": "Sáb", "6": "Dom" };

function hoyISO(diasExtra = 0): string {
  const d = new Date(Date.now() + diasExtra * 86400000 - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

interface Props {
  sucursales: Sucursal[];
  onCambioSucursales: () => void; // recargar la lista compartida al crear/editar
}

export default function PanelSucursales({ sucursales, onCambioSucursales }: Props) {
  const [editar, setEditar] = useState<Sucursal | null>(null);
  const [nueva, setNueva] = useState(false);

  // Días no laborables (festivos / cierres)
  const [dias, setDias] = useState<DiaNoLaborable[]>([]);
  const [cargandoDias, setCargandoDias] = useState(true);
  const [errorDias, setErrorDias] = useState<string | null>(null);
  const [nuevaFecha, setNuevaFecha] = useState("");
  const [motivo, setMotivo] = useState("");
  const [sucursalDia, setSucursalDia] = useState("");
  const [guardandoDia, setGuardandoDia] = useState(false);

  const cargarDias = useCallback(async () => {
    setCargandoDias(true);
    setErrorDias(null);
    try {
      const r = await fetch(`/api/rrhh/dias-no-laborables?desde=${hoyISO(-30)}&hasta=${hoyISO(365)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudieron cargar los días");
      setDias(data.dias || []);
    } catch (e) {
      setErrorDias(e instanceof Error ? e.message : "Error");
    } finally {
      setCargandoDias(false);
    }
  }, []);

  useEffect(() => {
    cargarDias();
  }, [cargarDias]);

  async function agregarDia() {
    if (!nuevaFecha) return setErrorDias("Elige la fecha.");
    if (motivo.trim().length < 3) return setErrorDias("Indica el motivo (festivo, inventario…).");
    setGuardandoDia(true);
    setErrorDias(null);
    try {
      const r = await fetch("/api/rrhh/dias-no-laborables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fecha: nuevaFecha,
          motivo: motivo.trim(),
          sucursal_id: sucursalDia ? Number(sucursalDia) : null,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo agregar");
      setNuevaFecha("");
      setMotivo("");
      setSucursalDia("");
      cargarDias();
    } catch (e) {
      setErrorDias(e instanceof Error ? e.message : "Error");
    } finally {
      setGuardandoDia(false);
    }
  }

  async function quitarDia(id: number) {
    if (!window.confirm("¿Quitar este día cerrado?")) return;
    try {
      const r = await fetch(`/api/rrhh/dias-no-laborables/${id}`, { method: "DELETE" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo quitar");
      cargarDias();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    }
  }

  const nombreSucursal = (id: number | null) =>
    id == null ? "Todas" : sucursales.find((s) => s.id === id)?.nombre || `Sucursal ${id}`;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Sucursales */}
      <div className="tarjeta p-5">
        <div className="mb-4 flex items-center justify-between">
          <p className="font-bold">Sucursales</p>
          <button onClick={() => setNueva(true)} className="btn-marca text-sm">Nueva</button>
        </div>
        {sucursales.length === 0 ? (
          <p className="text-sm text-tinta-suave">Sin sucursales.</p>
        ) : (
          <ul className="space-y-2">
            {sucursales.map((s) => (
              <li key={s.id} className={`rounded-lg border border-borde p-3 ${!s.activa ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {s.nombre}
                      {!s.activa && <span className="ml-2 text-xs font-normal text-tinta-suave">(cerrada)</span>}
                    </p>
                    <p className="text-xs text-tinta-suave">
                      {s.ciudad || "—"} · {s.hora_apertura}–{s.hora_cierre}
                    </p>
                    <p className="mt-1 text-xs text-tinta-suave">
                      {s.dias_atencion.split(",").filter(Boolean).map((d) => NOMBRE_DIA[d]).join(", ")}
                    </p>
                  </div>
                  <button onClick={() => setEditar(s)} className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca">
                    Editar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Días no laborables */}
      <div className="tarjeta p-5">
        <p className="mb-1 font-bold">Días cerrados</p>
        <p className="mb-4 text-sm text-tinta-suave">Festivos y cierres. La tienda no acepta entregas esos días.</p>

        <div className="mb-4 space-y-2 rounded-lg border border-borde p-3">
          <div className="flex gap-2">
            <input type="date" className="campo flex-1" value={nuevaFecha} onChange={(e) => setNuevaFecha(e.target.value)} />
            <select className="campo w-40" value={sucursalDia} onChange={(e) => setSucursalDia(e.target.value)}>
              <option value="">Todas</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <input className="campo flex-1" placeholder="Motivo (festivo, inventario…)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            <button onClick={agregarDia} disabled={guardandoDia} className="btn-marca">Agregar</button>
          </div>
        </div>

        {cargandoDias && <p className="text-sm text-tinta-suave">Cargando…</p>}
        {errorDias && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{errorDias}</p>}
        {!cargandoDias && dias.length === 0 && <p className="py-4 text-sm text-tinta-suave">No hay días cerrados próximos.</p>}
        {dias.length > 0 && (
          <ul className="divide-y divide-borde">
            {dias.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <span className="font-medium">{soloFecha(d.fecha)}</span>
                  <span className="ml-2 text-tinta-suave">{d.motivo}</span>
                  <span className="ml-2 rounded bg-crema px-1.5 py-0.5 text-xs text-tinta-suave">{nombreSucursal(d.sucursal_id)}</span>
                </div>
                <button onClick={() => quitarDia(d.id)} className="rounded-md border border-borde px-2 py-1 text-xs text-marca-600 hover:border-marca">
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(nueva || editar) && (
        <ModalSucursal
          sucursal={editar}
          onCerrar={() => { setNueva(false); setEditar(null); }}
          onHecho={() => { setNueva(false); setEditar(null); onCambioSucursales(); }}
        />
      )}
    </div>
  );
}
