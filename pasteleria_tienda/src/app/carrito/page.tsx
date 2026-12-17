"use client";

import Link from "next/link";
import { cop } from "@/lib/formato";
import { useCarrito } from "@/lib/carrito";

export default function CarritoPage() {
  const { items, total, cambiarCantidad, quitar } = useCarrito();

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-5xl">🛒</p>
        <h1 className="mt-4 text-xl font-bold">Tu carrito está vacío</h1>
        <p className="mt-2 text-tinta-suave">Explora nuestras tortas y postres y arma tu pedido.</p>
        <Link href="/" className="btn-rosa mt-6 inline-flex">Ver el catálogo</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Tu carrito</h1>

      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.presentacionId} className="tarjeta flex items-center gap-3 p-3">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-panel">
              {item.imagen ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imagen} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-2xl text-rosa-200">🍰</div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{item.productoNombre}</p>
              <p className="text-xs text-tinta-suave">{item.presentacionNombre}</p>
              <p className="text-sm font-bold text-rosa">{cop(item.precio)}</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => cambiarCantidad(item.presentacionId, item.cantidad - 1)} className="h-8 w-8 rounded-full border border-borde font-bold hover:border-rosa">−</button>
              <span className="w-6 text-center font-semibold">{item.cantidad}</span>
              <button onClick={() => cambiarCantidad(item.presentacionId, item.cantidad + 1)} className="h-8 w-8 rounded-full border border-borde font-bold hover:border-rosa">+</button>
            </div>
            <button onClick={() => quitar(item.presentacionId)} className="ml-2 text-xs text-rosa-600 hover:underline">Quitar</button>
          </div>
        ))}
      </div>

      <div className="tarjeta mt-6 p-5">
        <div className="flex items-center justify-between text-lg">
          <span className="font-semibold">Total</span>
          <span className="font-bold text-rosa">{cop(total)}</span>
        </div>
        <p className="mt-1 text-xs text-tinta-suave">En compras web se paga el 100% al confirmar el pedido.</p>
        <Link href="/checkout" className="btn-rosa mt-4 w-full">Continuar al pago</Link>
      </div>
    </div>
  );
}
