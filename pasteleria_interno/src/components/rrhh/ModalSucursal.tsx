"use client";

import { useState } from "react";
import type { Sucursal } from "./tipos";

interface Props {
  sucursal: Sucursal | null; // null = nueva
  onCerrar: () => void;
  onHecho: () => void;
}

const DIAS = [
  { v: "0", t: "Lun" },
  { v: "1", t: "Mar" },
  { v: "2", t: "Mié" },
  { v: "3", t: "Jue" },
  { v: "4", t: "Vie" },
  { v: "5", t: "Sáb" },
  { v: "6", t: "Dom" },
];

export default function ModalSucursal({ sucursal, onCerrar, onHecho }: Props) {
  const editando = !!sucursal;
  const [nombre, setNombre] = useState(sucursal?.nombre || "");
  const [direccion, setDireccion] = useState(sucursal?.direccion || "");
  const [ciudad, setCiudad] = useState(sucursal?.ciudad || "");
  const [telefono, setTelefono] = useState(sucursal?.telefono || "");
  const [apertura, setApertura] = useState(sucursal?.hora_apertura || "08:00");
  const [cierre, setCierre] = useState(sucursal?.hora_cierre || "20:00");
  const [activa, setActiva] = useState(sucursal?.activa ?? true);
  const [dias, setDias] = useState<string[]>(
    (sucursal?.dias_atencion || "0,1,2,3,4,5,6").split(",").filter(Boolean),
  );
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function toggleDia(v: string) {
    setDias((prev) => (prev.includes(v) ? prev.filter((d) => d !== v) : [...prev, v]));
  }

  async function guardar() {
    setError(null);
    if (nombre.trim().length < 2) return setError("El nombre es obligatorio.");
    if (dias.length === 0) return setError("Elige al menos un día de atención.");
    if (apertura >= cierre) return setError("La hora de apertura debe ser antes de la de cierre.");

    // Días ordenados como los espera el backend (0..6 separados por coma).
    const diasOrdenados = [...dias].sort().join(",");
    const cuerpo = {
      nombre: nombre.trim(),
      direccion: direccion.trim() || null,
      ciudad: ciudad.trim() || null,
      telefono: telefono.trim() || null,
      dias_atencion: diasOrdenados,
      hora_apertura: apertura,
      hora_cierre: cierre,
      ...(editando ? { activa } : {}),
    };

    setEnviando(true);
    try {
      let r: Response;
      if (editando) {
        r = await fetch(`/api/rrhh/sucursales/${sucursal!.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cuerpo),
        });
      } else {
        r = await fetch("/api/rrhh/sucursales", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cuerpo),
        });
      }
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo guardar");
      onHecho();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={enviando ? undefined : onCerrar} />
      <div className="relative w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold">{editando ? "Editar sucursal" : "Nueva sucursal"}</h3>
        <div className="space-y-3">
          <div>
            <label className="etiqueta">Nombre</label>
            <input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Dirección</label>
              <input className="campo" value={direccion} onChange={(e) => setDireccion(e.target.value)} />
            </div>
            <div className="w-36">
              <label className="etiqueta">Ciudad</label>
              <input className="campo" value={ciudad} onChange={(e) => setCiudad(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="etiqueta">Teléfono</label>
            <input className="campo" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          </div>
          <div>
            <label className="etiqueta">Días de atención</label>
            <div className="flex flex-wrap gap-1">
              {DIAS.map((d) => (
                <button
                  key={d.v}
                  type="button"
                  onClick={() => toggleDia(d.v)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${dias.includes(d.v) ? "bg-marca-600 text-white" : "bg-crema text-tinta-suave"}`}
                >
                  {d.t}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Apertura</label>
              <input type="time" className="campo" value={apertura} onChange={(e) => setApertura(e.target.value)} />
            </div>
            <div className="flex-1">
              <label className="etiqueta">Cierre</label>
              <input type="time" className="campo" value={cierre} onChange={(e) => setCierre(e.target.value)} />
            </div>
          </div>
          {editando && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={activa} onChange={(e) => setActiva(e.target.checked)} />
              Sucursal abierta (visible en la tienda)
            </label>
          )}
          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>
        <div className="mt-5 flex gap-2">
          <button onClick={onCerrar} disabled={enviando} className="btn-plano flex-1">Cancelar</button>
          <button onClick={guardar} disabled={enviando} className="btn-marca flex-1">
            {enviando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
