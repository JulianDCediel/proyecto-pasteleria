"use client";

import { useEffect, useState } from "react";
import type { Insumo, Presentacion, RecetaItem } from "./tipos";

interface Props {
  productoNombre: string;
  presentacion: Presentacion;
  onCerrar: () => void;
  onHecho: () => void; // recarga el catálogo al cerrar si hubo cambios
}

// Edita la receta de una presentación: qué insumos consume y cuánto de cada uno.
// Trabaja contra el backend al vuelo (agregar/editar/quitar) y marca si hubo cambios para recargar.
export default function ModalReceta({ productoNombre, presentacion, onCerrar, onHecho }: Props) {
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [receta, setReceta] = useState<RecetaItem[]>(presentacion.recetas || []);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [huboCambios, setHuboCambios] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  // Formulario para agregar un insumo nuevo.
  const [nuevoInsumo, setNuevoInsumo] = useState("");
  const [nuevaCantidad, setNuevaCantidad] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/inventario/insumos?solo_activos=true");
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "No se pudieron cargar los insumos");
        setInsumos(data.insumos || []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error");
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  function infoInsumo(id: number): Insumo | undefined {
    return insumos.find((i) => i.id === id);
  }

  // Insumos que todavía no están en la receta (para no repetir).
  const disponibles = insumos.filter((i) => !receta.some((r) => r.insumo_id === i.id));

  async function agregar() {
    setError(null);
    const insumoId = Number(nuevoInsumo);
    const cant = Number(nuevaCantidad);
    if (!insumoId) return setError("Elige un insumo.");
    if (!Number.isFinite(cant) || cant <= 0) return setError("Indica cuánto consume (mayor que cero).");
    setOcupado(true);
    try {
      const r = await fetch(`/api/catalogo/presentaciones/${presentacion.id}/receta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ insumo_id: insumoId, cantidad_requerida: cant }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo agregar");
      setReceta((prev) => [...prev, data.item]);
      setNuevoInsumo("");
      setNuevaCantidad("");
      setHuboCambios(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setOcupado(false);
    }
  }

  async function cambiarCantidad(item: RecetaItem, valor: string) {
    const cant = Number(valor);
    if (!Number.isFinite(cant) || cant <= 0) return;
    setError(null);
    setOcupado(true);
    try {
      const r = await fetch(`/api/catalogo/recetas/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cantidad_requerida: cant }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo actualizar");
      setReceta((prev) => prev.map((r) => (r.id === item.id ? data.item : r)));
      setHuboCambios(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setOcupado(false);
    }
  }

  async function quitar(item: RecetaItem) {
    setError(null);
    setOcupado(true);
    try {
      const r = await fetch(`/api/catalogo/recetas/${item.id}`, { method: "DELETE" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo quitar");
      setReceta((prev) => prev.filter((r) => r.id !== item.id));
      setHuboCambios(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setOcupado(false);
    }
  }

  function cerrar() {
    if (huboCambios) onHecho();
    else onCerrar();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={ocupado ? undefined : cerrar} />
      <div className="relative flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl bg-white p-5 shadow-xl">
        <h3 className="text-lg font-bold">Receta</h3>
        <p className="mb-4 text-sm text-tinta-suave">
          {productoNombre} · {presentacion.nombre_presentacion}. Insumos que consume cada unidad vendida.
        </p>

        {cargando ? (
          <p className="py-6 text-center text-sm text-tinta-suave">Cargando insumos…</p>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {receta.length === 0 ? (
                <p className="rounded-lg bg-crema px-3 py-4 text-center text-sm text-tinta-suave">
                  Esta presentación todavía no tiene insumos asignados.
                </p>
              ) : (
                <ul className="divide-y divide-borde">
                  {receta.map((item) => {
                    const ins = infoInsumo(item.insumo_id);
                    return (
                      <li key={item.id} className="flex items-center gap-2 py-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium" title={ins?.nombre}>
                          {ins ? ins.nombre : `Insumo #${item.insumo_id}`}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          defaultValue={item.cantidad_requerida}
                          disabled={ocupado}
                          onBlur={(e) => {
                            if (Number(e.target.value) !== item.cantidad_requerida) cambiarCantidad(item, e.target.value);
                          }}
                          className="w-20 shrink-0 rounded-lg border border-borde bg-white px-2 py-2 text-right text-sm outline-none focus:border-marca focus:ring-2 focus:ring-marca/20"
                        />
                        <span className="w-12 shrink-0 truncate text-xs text-tinta-suave" title={ins?.unidad_medida}>
                          {ins?.unidad_medida || ""}
                        </span>
                        <button
                          onClick={() => quitar(item)}
                          disabled={ocupado}
                          className="shrink-0 rounded-md border border-borde px-2 py-1 text-xs text-marca-600 hover:border-marca"
                        >
                          Quitar
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Agregar insumo */}
            <div className="mt-4 border-t border-borde pt-4">
              <p className="etiqueta">Agregar insumo</p>
              <select
                className="campo mb-2"
                value={nuevoInsumo}
                onChange={(e) => setNuevoInsumo(e.target.value)}
                disabled={ocupado || disponibles.length === 0}
              >
                <option value="">
                  {disponibles.length === 0 ? "No quedan insumos por agregar" : "Elegir insumo…"}
                </option>
                {disponibles.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nombre} ({i.unidad_medida})
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Cantidad"
                  className="w-32 shrink-0 rounded-lg border border-borde bg-white px-3 py-2 text-right text-sm outline-none focus:border-marca focus:ring-2 focus:ring-marca/20"
                  value={nuevaCantidad}
                  onChange={(e) => setNuevaCantidad(e.target.value)}
                  disabled={ocupado}
                />
                <button onClick={agregar} disabled={ocupado} className="btn-marca flex-1">
                  Agregar insumo
                </button>
              </div>
            </div>
          </>
        )}

        {error && <p className="mt-3 rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}

        <div className="mt-5 flex justify-end">
          <button onClick={cerrar} disabled={ocupado} className="btn-plano">Listo</button>
        </div>
      </div>
    </div>
  );
}
