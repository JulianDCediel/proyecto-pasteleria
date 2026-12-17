"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import IconoSistema from "./IconoSistema";

interface Props {
  usuario: { nombre?: string | null; rol: string; id_sucursal?: number | null };
  modulos: { modulo: string; titulo: string; ruta: string }[];
}

export default function MenuLateral({ usuario, modulos }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    setSaliendo(true);
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }

  const contenido = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-borde px-5 py-4">
        <IconoSistema className="h-9 w-9" />
        <div>
          <p className="whitespace-nowrap text-[15px] font-bold leading-tight text-tinta">Panel administrativo</p>
          <p className="text-xs text-tinta-suave">Gestión del negocio</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {modulos.map((m) => {
          const activo = pathname === m.ruta || pathname.startsWith(m.ruta + "/");
          return (
            <Link
              key={m.modulo}
              href={m.ruta}
              onClick={() => setAbierto(false)}
              className={`block rounded-lg px-3 py-2 text-sm font-medium transition ${
                activo ? "bg-marca-50 text-marca-700 font-semibold" : "text-tinta hover:bg-crema"
              }`}
            >
              {m.titulo}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-borde p-3">
        <div className="mb-2 px-2">
          <p className="truncate text-sm font-semibold">{usuario.nombre || "Usuario"}</p>
          <p className="text-xs text-tinta-suave">
            {usuario.rol}
            {usuario.id_sucursal ? ` · Sucursal ${usuario.id_sucursal}` : ""}
          </p>
        </div>
        <button onClick={salir} disabled={saliendo} className="btn-plano w-full">
          {saliendo ? "Saliendo…" : "Cerrar sesión"}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Barra superior solo en móvil */}
      <header className="flex items-center justify-between border-b border-borde bg-white px-4 py-3 md:hidden">
        <span className="flex items-center gap-2 text-base font-bold text-tinta"><IconoSistema className="h-7 w-7" /> Panel administrativo</span>
        <button onClick={() => setAbierto(true)} className="btn-plano" aria-label="Abrir menú">
          Menú
        </button>
      </header>

      {/* Menú fijo en escritorio */}
      <aside className="hidden w-60 shrink-0 border-r border-borde bg-white md:block">{contenido}</aside>

      {/* Menú deslizable en móvil */}
      {abierto && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-tinta/40" onClick={() => setAbierto(false)} />
          <div className="absolute left-0 top-0 h-full w-64 bg-white shadow-xl">{contenido}</div>
        </div>
      )}
    </>
  );
}
