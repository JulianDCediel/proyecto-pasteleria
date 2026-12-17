"use client";

import Link from "next/link";
import { cop } from "@/lib/formato";
import type { Producto } from "@/lib/tipos";
import Estrellas from "./Estrellas";

export default function TarjetaProducto({ producto }: { producto: Producto }) {
  const foto = producto.imagenes?.[0];
  const precio = producto.precio_min ?? producto.presentaciones?.[0]?.precio ?? 0;
  const variasPresentaciones = (producto.presentaciones?.length ?? 0) > 1 || producto.precio_min !== producto.precio_max;

  return (
    <Link
      href={`/producto/${producto.id}`}
      className="tarjeta group flex flex-col overflow-hidden transition hover:-translate-y-1 hover:border-rosa-200 hover:shadow-suave"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-panel">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto} alt={producto.nombre} className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
        ) : (
          <div className="flex h-full items-center justify-center text-5xl text-rosa-200">🍰</div>
        )}
        {/* Velo rosado al pasar el mouse */}
        <span className="pointer-events-none absolute inset-0 bg-rosa/0 transition group-hover:bg-rosa/5" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        {producto.categoria && <span className="text-xs uppercase tracking-wide text-rosa-600/70">{producto.categoria}</span>}
        <h3 className="line-clamp-2 text-sm font-semibold group-hover:text-rosa-600">{producto.nombre}</h3>
        {/* Calificación promedio */}
        <span className="mt-1 flex items-center gap-1 text-xs text-tinta-suave">
          {producto.total_resenas ? (
            <>
              <Estrellas valor={producto.promedio_calificacion ?? 0} />
              <span className="font-semibold text-tinta">{(producto.promedio_calificacion ?? 0).toFixed(1)}</span>
              <span>({producto.total_resenas})</span>
            </>
          ) : (
            <>
              <Estrellas valor={0} />
              <span>Sin reseñas</span>
            </>
          )}
        </span>
        <span className="mt-auto pt-3">
          {variasPresentaciones && <span className="mr-1 text-xs text-tinta-suave">desde</span>}
          <span className="text-lg font-bold text-rosa">{cop(precio)}</span>
        </span>
      </div>
    </Link>
  );
}
