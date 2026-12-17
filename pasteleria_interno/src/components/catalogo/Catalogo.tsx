"use client";

import { useCallback, useEffect, useState } from "react";
import { cop } from "@/lib/formato";
import type { Producto } from "./tipos";
import ModalProducto from "./ModalProducto";
import ModalPresentacion from "./ModalPresentacion";
import ModalReceta from "./ModalReceta";
import ModalImagenes from "./ModalImagenes";

export default function Catalogo({ puedeEditar }: { puedeEditar: boolean }) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [q, setQ] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nuevoProducto, setNuevoProducto] = useState(false);
  // Edición de presentación: { producto, presentacion | null (nueva) }
  const [editPres, setEditPres] = useState<{ producto: Producto; presentacion: Producto["presentaciones"][0] | null } | null>(null);
  const [editProd, setEditProd] = useState<Producto | null>(null);
  // Edición de receta: { producto, presentacion }
  const [editReceta, setEditReceta] = useState<{ producto: Producto; presentacion: Producto["presentaciones"][0] } | null>(null);
  const [editFotos, setEditFotos] = useState<Producto | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch(`/api/catalogo/productos?q=${encodeURIComponent(q)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el catálogo");
      setProductos(data.productos || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(cargar, 300);
    return () => clearTimeout(t);
  }, [cargar]);

  return (
    <div className="p-4 lg:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Catálogo</h1>
        {puedeEditar && (
          <button onClick={() => setNuevoProducto(true)} className="btn-marca text-sm">Nuevo producto</button>
        )}
      </div>

      <input className="campo mb-4 max-w-md" placeholder="Buscar producto…" value={q} onChange={(e) => setQ(e.target.value)} />

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && (
        <div className="space-y-3">
          {productos.length === 0 && <p className="py-10 text-center text-sm text-tinta-suave">Sin productos.</p>}
          {productos.map((p) => (
            <div key={p.id} className={`tarjeta p-4 ${!p.activo ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-3">
                  {/* Miniatura (o marco vacío) */}
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-borde bg-panel">
                    {p.imagenes && p.imagenes.length > 0 ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imagenes[0].url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-tinta-suave">Sin foto</div>
                    )}
                  </div>
                  <div>
                    <p className="font-bold">
                      {p.nombre}
                      {!p.activo && <span className="ml-2 text-xs font-normal text-tinta-suave">(inactivo)</span>}
                    </p>
                    {p.categoria && <p className="text-xs text-tinta-suave">{p.categoria}</p>}
                    {p.descripcion && <p className="mt-1 text-sm text-tinta-suave">{p.descripcion}</p>}
                  </div>
                </div>
                {puedeEditar && (
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => setEditFotos(p)} className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca">
                      Fotos{p.imagenes && p.imagenes.length > 0 ? ` (${p.imagenes.length})` : ""}
                    </button>
                    <button onClick={() => setEditProd(p)} className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca">
                      Editar
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-3 divide-y divide-borde border-t border-borde">
                {p.presentaciones.map((pr) => (
                  <div key={pr.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="text-sm font-medium">{pr.nombre_presentacion}</span>
                      {!pr.activo && <span className="ml-2 text-xs text-tinta-suave">(inactiva)</span>}
                      {pr.iva_porcentaje > 0 && (
                        <span className="ml-2 rounded bg-panel px-1.5 py-0.5 text-xs text-tinta-suave">IVA {pr.iva_porcentaje}%</span>
                      )}
                      <span
                        className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
                          pr.recetas && pr.recetas.length > 0 ? "bg-crema text-tinta-suave" : "bg-marca-50 text-marca-600"
                        }`}
                      >
                        {pr.recetas && pr.recetas.length > 0 ? `${pr.recetas.length} insumo(s)` : "Sin receta"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-marca">{cop(pr.precio)}</span>
                      {puedeEditar && (
                        <>
                          <button
                            onClick={() => setEditReceta({ producto: p, presentacion: pr })}
                            className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca"
                          >
                            Receta
                          </button>
                          <button
                            onClick={() => setEditPres({ producto: p, presentacion: pr })}
                            className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca"
                          >
                            Editar
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {puedeEditar && (
                <button
                  onClick={() => setEditPres({ producto: p, presentacion: null })}
                  className="mt-3 text-sm font-medium text-marca hover:underline"
                >
                  + Agregar presentación
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {nuevoProducto && (
        <ModalProducto onCerrar={() => setNuevoProducto(false)} onHecho={() => { setNuevoProducto(false); cargar(); }} />
      )}
      {editProd && (
        <ModalProducto
          producto={editProd}
          onCerrar={() => setEditProd(null)}
          onHecho={() => { setEditProd(null); cargar(); }}
        />
      )}
      {editPres && (
        <ModalPresentacion
          productoId={editPres.producto.id}
          presentacion={editPres.presentacion}
          onCerrar={() => setEditPres(null)}
          onHecho={() => { setEditPres(null); cargar(); }}
        />
      )}
      {editReceta && (
        <ModalReceta
          productoNombre={editReceta.producto.nombre}
          presentacion={editReceta.presentacion}
          onCerrar={() => setEditReceta(null)}
          onHecho={() => { setEditReceta(null); cargar(); }}
        />
      )}
      {editFotos && (
        <ModalImagenes
          producto={editFotos}
          onCerrar={() => setEditFotos(null)}
          onHecho={() => { setEditFotos(null); cargar(); }}
        />
      )}
    </div>
  );
}
