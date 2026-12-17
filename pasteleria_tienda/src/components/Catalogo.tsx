"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Producto } from "@/lib/tipos";
import TarjetaProducto from "./TarjetaProducto";

interface Categoria { categoria: string; total: number }

const ORDENES = [
  { v: "recientes", t: "Novedades" },
  { v: "mejor_calificados", t: "Mejor calificados" },
  { v: "precio_asc", t: "Precio: menor" },
  { v: "precio_desc", t: "Precio: mayor" },
  { v: "nombre", t: "Nombre" },
];

const PAGINA = 24;

export default function Catalogo() {
  const [q, setQ] = useState("");
  const [categoria, setCategoria] = useState("");
  const [orden, setOrden] = useState("recientes");
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [items, setItems] = useState<Producto[]>([]);
  const [total, setTotal] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const primeraCarga = useRef(true);

  const cargar = useCallback(async (reemplazar: boolean) => {
    setCargando(true);
    setError(null);
    try {
      const skip = reemplazar ? 0 : items.length;
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (categoria) params.set("categoria", categoria);
      params.set("orden", orden);
      params.set("skip", String(skip));
      params.set("limit", String(PAGINA));
      const r = await fetch(`/api/catalogo?${params.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el catálogo");
      setItems((prev) => (reemplazar ? data.items : [...prev, ...data.items]));
      setTotal(data.total || 0);
      if (primeraCarga.current) {
        setCategorias(data.categorias || []);
        primeraCarga.current = false;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, categoria, orden, items.length]);

  // Recargar (reemplazando) cuando cambian filtros/búsqueda, con pequeño retardo.
  useEffect(() => {
    const t = setTimeout(() => cargar(true), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, categoria, orden]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-5 text-center">
        <h2 className="text-2xl font-bold">Nuestros productos</h2>
        <div className="separador-rosa mx-auto mt-2 w-24" />
      </div>

      {/* Buscador y orden */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          className="campo sm:max-w-md"
          placeholder="Buscar tortas, postres…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className="campo sm:max-w-[200px]" value={orden} onChange={(e) => setOrden(e.target.value)}>
          {ORDENES.map((o) => (
            <option key={o.v} value={o.v}>{o.t}</option>
          ))}
        </select>
      </div>

      {/* Categorías */}
      {categorias.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          <Chip activo={categoria === ""} onClick={() => setCategoria("")}>Todo</Chip>
          {categorias.map((c) => (
            <Chip key={c.categoria} activo={categoria === c.categoria} onClick={() => setCategoria(c.categoria)}>
              {c.categoria}
            </Chip>
          ))}
        </div>
      )}

      {error && <div className="tarjeta p-4 text-sm text-rosa-600">{error}</div>}

      {items.length === 0 && !cargando && !error && (
        <p className="py-16 text-center text-tinta-suave">No encontramos productos para esa búsqueda.</p>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((p) => (
          <TarjetaProducto key={p.id} producto={p} />
        ))}
      </div>

      {cargando && <p className="py-6 text-center text-sm text-tinta-suave">Cargando…</p>}

      {!cargando && items.length < total && (
        <div className="mt-8 text-center">
          <button onClick={() => cargar(false)} className="btn-contorno">Ver más</button>
        </div>
      )}
    </section>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
        activo ? "bg-rosa text-white shadow-suave" : "border border-borde bg-white text-tinta hover:border-rosa"
      }`}
    >
      {children}
    </button>
  );
}
