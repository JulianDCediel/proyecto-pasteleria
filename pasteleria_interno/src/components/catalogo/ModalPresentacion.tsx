"use client";

import { useState } from "react";
import type { Presentacion } from "./tipos";

interface Props {
  productoId: number;
  presentacion: Presentacion | null; // null = nueva
  onCerrar: () => void;
  onHecho: () => void;
}

export default function ModalPresentacion({ productoId, presentacion, onCerrar, onHecho }: Props) {
  const editando = !!presentacion;
  const [nombre, setNombre] = useState(presentacion?.nombre_presentacion || "");
  const [precio, setPrecio] = useState(presentacion ? String(presentacion.precio) : "");
  const [iva, setIva] = useState(String(presentacion?.iva_porcentaje ?? 0));
  const [activo, setActivo] = useState(presentacion?.activo ?? true);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [eliminando, setEliminando] = useState(false);

  async function eliminar() {
    if (!presentacion) return;
    if (!window.confirm(`¿Eliminar la presentación "${presentacion.nombre_presentacion}"? Esta acción no se puede deshacer.`)) return;
    setError(null);
    setEliminando(true);
    try {
      const r = await fetch(`/api/catalogo/presentaciones/${presentacion.id}`, { method: "DELETE" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo eliminar");
      onHecho();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEliminando(false);
    }
  }

  async function guardar() {
    setError(null);
    const precioNum = Number(precio.replace(/[^\d]/g, ""));
    if (!nombre.trim() || !precioNum) {
      setError("Indica el nombre y el precio.");
      return;
    }
    setEnviando(true);
    try {
      let r: Response;
      if (editando) {
        r = await fetch(`/api/catalogo/presentaciones/${presentacion!.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre_presentacion: nombre, precio: precioNum, iva_porcentaje: Number(iva), activo }),
        });
      } else {
        r = await fetch(`/api/catalogo/productos/${productoId}/presentaciones`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre_presentacion: nombre, precio: precioNum, iva_porcentaje: Number(iva) }),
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
      <div className="relative w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold">{editando ? "Editar presentación" : "Nueva presentación"}</h3>
        <div className="space-y-3">
          <div>
            <label className="etiqueta">Nombre</label>
            <input className="campo" placeholder="Porción, Entera, x6…" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Precio (con IVA incluido)</label>
              <input className="campo text-lg" inputMode="numeric" value={precio} onChange={(e) => setPrecio(e.target.value)} />
            </div>
            <div className="w-28">
              <label className="etiqueta">IVA</label>
              <select className="campo" value={iva} onChange={(e) => setIva(e.target.value)}>
                <option value="0">Sin IVA</option>
                <option value="5">5%</option>
                <option value="19">19%</option>
              </select>
            </div>
          </div>
          {editando && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
              Activa (se puede vender)
            </label>
          )}
          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>
        <div className="mt-5 flex items-center gap-2">
          {editando && (
            <button
              onClick={eliminar}
              disabled={enviando || eliminando}
              className="rounded-lg border border-borde px-3 py-2 text-sm font-semibold text-marca-600 hover:border-marca disabled:opacity-50"
            >
              {eliminando ? "Eliminando…" : "Eliminar"}
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button onClick={onCerrar} disabled={enviando || eliminando} className="btn-plano">Cancelar</button>
            <button onClick={guardar} disabled={enviando || eliminando} className="btn-marca">
              {enviando ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
