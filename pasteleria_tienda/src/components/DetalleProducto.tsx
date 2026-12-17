"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cop } from "@/lib/formato";
import { useCarrito } from "@/lib/carrito";
import type { Producto, Presentacion } from "@/lib/tipos";
import Estrellas from "./Estrellas";
import Resenas, { type Resena, type ResumenResenas } from "./Resenas";

export default function DetalleProducto({
  producto,
  resenas,
  resumen,
}: {
  producto: Producto;
  resenas: Resena[];
  resumen: ResumenResenas;
}) {
  const router = useRouter();
  const { agregar } = useCarrito();
  const fotos = producto.imagenes && producto.imagenes.length > 0 ? producto.imagenes : [];
  const [fotoActiva, setFotoActiva] = useState(0);
  const presentaciones = producto.presentaciones || [];
  const [presentacion, setPresentacion] = useState<Presentacion | null>(presentaciones[0] ?? null);
  const [cantidad, setCantidad] = useState(1);
  const [agregado, setAgregado] = useState(false);

  function alCarrito(irAlCarrito: boolean) {
    if (!presentacion) return;
    agregar({
      presentacionId: presentacion.id,
      productoId: producto.id,
      productoNombre: producto.nombre,
      presentacionNombre: presentacion.nombre_presentacion,
      precio: presentacion.precio,
      cantidad,
      imagen: fotos[0] || null,
    });
    if (irAlCarrito) {
      router.push("/carrito");
    } else {
      setAgregado(true);
      setTimeout(() => setAgregado(false), 2000);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Link href="/" className="mb-4 inline-block text-sm text-tinta-suave hover:text-rosa">← Volver al catálogo</Link>

      <div className="grid gap-8 md:grid-cols-2">
        {/* Galería */}
        <div>
          <div className="aspect-square w-full overflow-hidden rounded-2xl border border-borde bg-panel">
            {fotos.length > 0 ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fotos[fotoActiva]} alt={producto.nombre} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-7xl text-rosa-200">🍰</div>
            )}
          </div>
          {fotos.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {fotos.map((url, i) => (
                <button
                  key={url}
                  onClick={() => setFotoActiva(i)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${i === fotoActiva ? "border-rosa" : "border-transparent"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Datos */}
        <div>
          {producto.categoria && <span className="text-sm text-tinta-suave">{producto.categoria}</span>}
          <h1 className="text-2xl font-bold">{producto.nombre}</h1>
          <a href="#resenas" className="mt-1 flex items-center gap-2 text-sm text-tinta-suave hover:text-rosa">
            <Estrellas valor={resumen.promedio} />
            {resumen.total ? (
              <span>
                <b className="text-tinta">{resumen.promedio.toFixed(1)}</b> ·{" "}
                {resumen.total === 1 ? "1 reseña" : `${resumen.total} reseñas`}
              </span>
            ) : (
              <span>Sin reseñas todavía</span>
            )}
          </a>
          {producto.descripcion && <p className="mt-3 text-tinta-suave">{producto.descripcion}</p>}

          <p className="etiqueta mt-6">Presentación</p>
          <div className="space-y-2">
            {presentaciones.map((pr) => (
              <button
                key={pr.id}
                onClick={() => setPresentacion(pr)}
                className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                  presentacion?.id === pr.id ? "border-rosa bg-rosa-50" : "border-borde hover:border-rosa"
                }`}
              >
                <span className="text-sm font-medium">{pr.nombre_presentacion}</span>
                <span className="font-bold text-rosa">{cop(pr.precio)}</span>
              </button>
            ))}
            {presentaciones.length === 0 && (
              <p className="text-sm text-tinta-suave">Este producto no está disponible por ahora.</p>
            )}
          </div>

          {presentacion && (
            <div className="mt-6">
              <div className="mb-4 flex items-center gap-4">
                <span className="text-sm text-tinta-suave">Cantidad</span>
                <div className="flex items-center gap-3">
                  <button onClick={() => setCantidad((c) => Math.max(1, c - 1))} className="h-9 w-9 rounded-full border border-borde text-lg font-bold hover:border-rosa">−</button>
                  <span className="w-8 text-center text-lg font-semibold">{cantidad}</span>
                  <button onClick={() => setCantidad((c) => c + 1)} className="h-9 w-9 rounded-full border border-borde text-lg font-bold hover:border-rosa">+</button>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button onClick={() => alCarrito(false)} className="btn-contorno flex-1">
                  {agregado ? "Agregado ✓" : "Agregar al carrito"}
                </button>
                <button onClick={() => alCarrito(true)} className="btn-rosa flex-1">
                  Comprar · {cop(presentacion.precio * cantidad)}
                </button>
              </div>
              <p className="mt-3 text-center text-xs text-tinta-suave">
                Pedido por encargo: eliges la sucursal y el día de entrega al pagar.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Reseñas */}
      <div id="resenas" className="scroll-mt-20">
        <Resenas productoId={producto.id} resenasIniciales={resenas} resumen={resumen} />
      </div>
    </div>
  );
}
