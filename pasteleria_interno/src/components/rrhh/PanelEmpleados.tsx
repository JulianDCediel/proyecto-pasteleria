"use client";

import { useCallback, useEffect, useState } from "react";
import { cop } from "@/lib/formato";
import type { Empleado, Sucursal } from "./tipos";
import ModalEmpleado from "./ModalEmpleado";

export default function PanelEmpleados({ sucursales }: { sucursales: Sucursal[] }) {
  const [q, setQ] = useState("");
  const [sucursalFiltro, setSucursalFiltro] = useState("");
  const [soloActivos, setSoloActivos] = useState(true);
  const [lista, setLista] = useState<Empleado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editar, setEditar] = useState<Empleado | null>(null);
  const [nuevo, setNuevo] = useState(false);

  const nombreSucursal = (id: number | null) =>
    id == null ? "—" : sucursales.find((s) => s.id === id)?.nombre || `Sucursal ${id}`;

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set("q", q.trim());
      if (sucursalFiltro) qs.set("id_sucursal", sucursalFiltro);
      if (soloActivos) qs.set("activo", "true");
      const r = await fetch(`/api/empleados?${qs.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudieron cargar los empleados");
      setLista(data.empleados || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [q, sucursalFiltro, soloActivos]);

  useEffect(() => {
    const t = setTimeout(cargar, 300);
    return () => clearTimeout(t);
  }, [cargar]);

  async function cambiarEstado(emp: Empleado) {
    if (emp.is_active) {
      const motivo = window.prompt(`Motivo del retiro de ${emp.nombres} ${emp.apellidos}:`);
      if (!motivo || motivo.trim().length < 3) return;
      await enviarEstado(emp.id, false, motivo.trim());
    } else {
      if (!window.confirm(`¿Reactivar a ${emp.nombres} ${emp.apellidos}?`)) return;
      await enviarEstado(emp.id, true);
    }
  }

  async function enviarEstado(id: number, activo: boolean, motivo?: string) {
    try {
      const r = await fetch(`/api/empleados/${id}/estado`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activo, motivo }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cambiar el estado");
      cargar();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <input className="campo max-w-xs" placeholder="Buscar por nombre o documento…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="campo w-48" value={sucursalFiltro} onChange={(e) => setSucursalFiltro(e.target.value)}>
          <option value="">Todas las sucursales</option>
          {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-tinta-suave">
          <input type="checkbox" checked={soloActivos} onChange={(e) => setSoloActivos(e.target.checked)} />
          Solo activos
        </label>
        <button onClick={() => setNuevo(true)} className="btn-marca ml-auto text-sm">Nuevo empleado</button>
      </div>

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && (
        <div className="tarjeta p-5">
          {lista.length === 0 ? (
            <p className="py-8 text-center text-sm text-tinta-suave">Sin empleados.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                    <th className="py-2 pr-4">Empleado</th>
                    <th className="py-2 pr-4">Documento</th>
                    <th className="py-2 pr-4">Cargo</th>
                    <th className="py-2 pr-4">Sucursal</th>
                    <th className="py-2 pr-4 text-right">Salario</th>
                    <th className="py-2 pr-4">Estado</th>
                    <th className="py-2 pr-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((e) => (
                    <tr key={e.id} className={`border-b border-borde ${!e.is_active ? "opacity-50" : ""}`}>
                      <td className="py-2 pr-4 font-medium">{e.nombres} {e.apellidos}</td>
                      <td className="py-2 pr-4 text-tinta-suave">{e.tipo_documento} {e.numero_documento}</td>
                      <td className="py-2 pr-4">{e.cargo}</td>
                      <td className="py-2 pr-4 text-tinta-suave">{nombreSucursal(e.id_sucursal)}</td>
                      <td className="py-2 pr-4 text-right">{cop(e.salario)}</td>
                      <td className="py-2 pr-4">
                        {e.is_active ? <span className="text-ok">Activo</span> : <span className="text-tinta-suave">Retirado</span>}
                      </td>
                      <td className="py-2 pr-4 text-right">
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setEditar(e)} className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca">Editar</button>
                          <button
                            onClick={() => cambiarEstado(e)}
                            className={`rounded-md border border-borde px-2 py-1 text-xs hover:border-marca ${e.is_active ? "text-marca-600" : "text-ok"}`}
                          >
                            {e.is_active ? "Retirar" : "Reactivar"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {(nuevo || editar) && (
        <ModalEmpleado
          empleado={editar}
          sucursales={sucursales}
          onCerrar={() => { setNuevo(false); setEditar(null); }}
          onHecho={() => { setNuevo(false); setEditar(null); cargar(); }}
        />
      )}
    </div>
  );
}
