"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCarrito } from "@/lib/carrito";
import type { ConfigTienda } from "@/lib/tipos";
import Logo from "./Logo";

interface EstadoSesion {
  autenticado: boolean;
  usuario?: { nombre?: string | null; email: string };
}

export default function Encabezado({ config }: { config: ConfigTienda }) {
  const { unidades } = useCarrito();
  const [sesion, setSesion] = useState<EstadoSesion>({ autenticado: false });

  useEffect(() => {
    fetch("/api/sesion")
      .then((r) => r.json())
      .then(setSesion)
      .catch(() => {});
  }, []);

  const nombre = sesion.usuario?.nombre || sesion.usuario?.email?.split("@")[0];

  return (
    <header className="sticky top-0 z-30 border-b border-borde bg-crema/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <Logo config={config} />
          <span className="text-xl font-bold text-rosa">{config.nombre_corto}</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-tinta md:flex">
          <Link href="/" className="hover:text-rosa">Catálogo</Link>
          <Link href="/mis-pedidos" className="hover:text-rosa">Mis pedidos</Link>
        </nav>

        <div className="flex items-center gap-3">
          {sesion.autenticado ? (
            <Link
              href="/mi-cuenta"
              className="flex items-center gap-2 rounded-full border border-borde bg-white py-1 pl-1 pr-3 text-sm font-medium text-tinta transition hover:border-rosa"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-rosa-100 text-xs font-bold text-rosa">
                {(nombre || "?")[0]?.toUpperCase()}
              </span>
              <span className="hidden sm:block">{nombre}</span>
            </Link>
          ) : (
            <Link href="/login" className="hidden text-sm font-medium text-tinta hover:text-rosa sm:block">
              Entrar
            </Link>
          )}

          <Link
            href="/carrito"
            className="relative inline-flex items-center gap-2 rounded-full bg-rosa px-4 py-2 text-sm font-semibold text-white shadow-suave hover:bg-rosa-600"
          >
            Carrito
            {unidades > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-rosa">
                {unidades}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
