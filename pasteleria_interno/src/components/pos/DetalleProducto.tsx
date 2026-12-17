"use client";

import { useState } from "react";
import { cop } from "@/lib/formato";
import type { Producto, Presentacion, LineaTicket } from "./tipos";

interface Props {
  producto: Producto;
  vitrina: Record<number, number>;
  onCerrar: () => void;
  onAgregar: (l: LineaTicket) => void;
}

// Vista grande del producto: galería de fotos, presentaciones y cantidad antes de agregar al ticket.
export default function DetalleProducto({ producto, vitrina, onCerrar, onAgregar }: Props) {
  const fotos = producto.imagenes && producto.imagenes.length > 0 ? producto.imagenes : [];
  const [fotoActiva, setFotoActiva] = useState(0);
  // Preselecciona la primera presentación (o la única).
  const [presentacion, setPresentacion] = useState<Presentacion | null>(producto.presentaciones[0] ?? null);
  const [cantidad, setCantidad] = useState(1);

  function agregar() {
    if (!presentacion) return;
    onAgregar({
      presentacionId: presentacion.id,
      productoNombre: producto.nombre,
      presentacionNombre: presentacion.nombre,
      precio: presentacion.precio,
      cantidad,
    });
    onCerrar();
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={onCerrar} />
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl md:flex-row">
        {/* Galería */}
        <div className="flex w-full flex-col bg-panel md:w-1/2">
          <div className="aspect-square w-full bg-panel">
            {fotos.length > 0 ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fotos[fotoActiva]} alt={producto.nombre} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-6xl text-borde">📦</div>
            )}
          </div>
          {fotos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto p-3">
              {fotos.map((url, i) => (
                <button
                  key={url}
                  onClick={() => setFotoActiva(i)}
                  className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 ${i === fotoActiva ? "border-marca" : "border-transparent"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Datos y acción */}
        <div className="flex min-h-0 w-full flex-col p-5 md:w-1/2">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <h3 className="text-xl font-bold">{producto.nombre}</h3>
            {producto.categoria && <p className="text-xs text-tinta-suave">{producto.categoria}</p>}
            {producto.descripcion && <p className="mt-2 text-sm text-tinta-suave">{producto.descripcion}</p>}

            <p className="etiqueta mt-5">Presentación</p>
            <div className="space-y-2">
              {producto.presentaciones.map((pr) => (
                <button
                  key={pr.id}
                  onClick={() => setPresentacion(pr)}
                  className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                    presentacion?.id === pr.id ? "border-marca bg-marca-50" : "border-borde hover:border-marca"
                  }`}
                >
                  <span>
                    <span className="block text-sm font-medium">{pr.nombre}</span>
                    <span className={`text-xs ${(vitrina[pr.id] || 0) > 0 ? "font-semibold text-ok" : "text-tinta-suave"}`}>
                      {(vitrina[pr.id] || 0) > 0 ? `${vitrina[pr.id]} en vitrina` : "Sin vitrina · solo encargo"}
                    </span>
                  </span>
                  <span className="text-sm font-bold text-marca">{cop(pr.precio)}</span>
                </button>
              ))}
              {producto.presentaciones.length === 0 && (
                <p className="text-sm text-tinta-suave">Este producto no tiene presentaciones para vender.</p>
              )}
            </div>
          </div>

          {/* Cantidad + agregar */}
          {presentacion && (
            <div className="mt-4 border-t border-borde pt-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm text-tinta-suave">Cantidad</span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setCantidad((c) => Math.max(1, c - 1))}
                    className="h-9 w-9 rounded-lg border border-borde text-lg font-bold hover:border-marca"
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-lg font-semibold">{cantidad}</span>
                  <button
                    onClick={() => setCantidad((c) => c + 1)}
                    className="h-9 w-9 rounded-lg border border-borde text-lg font-bold hover:border-marca"
                  >
                    +
                  </button>
                </div>
              </div>
              <button onClick={agregar} className="btn-marca w-full">
                Agregar · {cop(presentacion.precio * cantidad)}
              </button>
            </div>
          )}
        </div>

        <button
          onClick={onCerrar}
          className="absolute right-2 top-2 rounded-full bg-white/90 px-2.5 py-1 text-sm font-bold text-tinta shadow hover:bg-white"
          aria-label="Cerrar"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
