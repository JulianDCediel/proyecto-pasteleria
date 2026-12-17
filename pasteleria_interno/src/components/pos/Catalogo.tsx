"use client";

import { useMemo, useState } from "react";
import { cop } from "@/lib/formato";
import type { Producto, LineaTicket } from "./tipos";
import DetalleProducto from "./DetalleProducto";

interface Props {
  productos: Producto[];
  categorias: string[];
  vitrina: Record<number, number>;
  onAgregar: (l: LineaTicket) => void;
}

export default function Catalogo({ productos, categorias, vitrina, onAgregar }: Props) {
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  // Producto abierto en la vista grande de detalle.
  const [detalle, setDetalle] = useState<Producto | null>(null);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos.filter((p) => {
      if (categoria && p.categoria !== categoria) return false;
      if (q && !p.nombre.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [productos, busqueda, categoria]);

  function precioDesde(p: Producto): number {
    return Math.min(...p.presentaciones.map((pr) => pr.precio));
  }

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-4 mb-4 bg-panel px-4 pb-3 pt-1">
        <input
          type="search"
          placeholder="Buscar producto…"
          className="campo"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        {categorias.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip activo={categoria === null} onClick={() => setCategoria(null)}>
              Todos
            </Chip>
            {categorias.map((c) => (
              <Chip key={c} activo={categoria === c} onClick={() => setCategoria(c)}>
                {c}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {filtrados.length === 0 ? (
        <p className="py-10 text-center text-sm text-tinta-suave">No hay productos para esa búsqueda.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {filtrados.map((p) => (
            <button
              key={p.id}
              onClick={() => setDetalle(p)}
              disabled={p.presentaciones.length === 0}
              className="tarjeta flex flex-col overflow-hidden text-left transition hover:border-marca hover:shadow-sm disabled:opacity-50"
            >
              <div className="relative aspect-[4/3] w-full bg-panel">
                <EnVitrina unidades={p.presentaciones.reduce((s, pr) => s + (vitrina[pr.id] || 0), 0)} />
                {p.imagen ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imagen} alt={p.nombre} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-3xl text-borde">📦</div>
                )}
              </div>
              <div className="flex flex-1 flex-col p-3">
                <span className="line-clamp-2 text-sm font-semibold">{p.nombre}</span>
                <span className="mt-auto pt-2 text-sm font-bold text-marca">
                  {p.presentaciones.length > 1 ? `desde ${cop(precioDesde(p))}` : cop(precioDesde(p))}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {detalle && (
        <DetalleProducto
          producto={detalle}
          vitrina={vitrina}
          onCerrar={() => setDetalle(null)}
          onAgregar={onAgregar}
        />
      )}
    </div>
  );
}

/** Etiqueta de unidades listas en vitrina (o "Solo encargo" si no hay). */
function EnVitrina({ unidades }: { unidades: number }) {
  return (
    <span
      className={`absolute left-2 top-2 z-10 rounded-md px-2 py-0.5 text-xs font-semibold shadow-sm ${
        unidades > 0 ? "bg-ok text-white" : "bg-white/90 text-tinta-suave"
      }`}
    >
      {unidades > 0 ? `Vitrina: ${unidades}` : "Solo encargo"}
    </span>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-sm font-medium transition ${
        activo ? "bg-tinta text-white" : "border border-borde bg-white text-tinta hover:bg-white"
      }`}
    >
      {children}
    </button>
  );
}
