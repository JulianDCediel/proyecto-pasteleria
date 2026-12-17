"use client";

import { useState } from "react";
import type { Producto } from "./tipos";

interface Props {
  producto?: Producto;
  onCerrar: () => void;
  onHecho: () => void;
}

export default function ModalProducto({ producto, onCerrar, onHecho }: Props) {
  const editando = !!producto;
  const [nombre, setNombre] = useState(producto?.nombre || "");
  const [descripcion, setDescripcion] = useState(producto?.descripcion || "");
  const [categoria, setCategoria] = useState(producto?.categoria || "");
  const [activo, setActivo] = useState(producto?.activo ?? true);
  // Al crear, una primera presentación (precio/IVA) para que el producto nazca vendible.
  const [presNombre, setPresNombre] = useState("Unidad");
  const [precio, setPrecio] = useState("");
  const [iva, setIva] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar() {
    setError(null);
    if (!nombre.trim()) {
      setError("El producto necesita un nombre.");
      return;
    }
    setEnviando(true);
    try {
      let r: Response;
      if (editando) {
        r = await fetch(`/api/catalogo/productos/${producto!.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, descripcion: descripcion || null, categoria: categoria || null, activo }),
        });
      } else {
        const precioNum = Number(precio.replace(/[^\d]/g, ""));
        if (!precioNum) {
          setError("Indica el precio de la primera presentación.");
          setEnviando(false);
          return;
        }
        r = await fetch("/api/catalogo/productos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nombre,
            descripcion: descripcion || null,
            categoria: categoria || null,
            presentaciones: [{ nombre_presentacion: presNombre || "Unidad", precio: precioNum, iva_porcentaje: Number(iva) }],
          }),
        });
      }
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo guardar");
      onHecho();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={enviando ? undefined : onCerrar} />
      <div className="relative w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold">{editando ? "Editar producto" : "Nuevo producto"}</h3>
        <div className="space-y-3">
          <div>
            <label className="etiqueta">Nombre</label>
            <input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div>
            <label className="etiqueta">Categoría</label>
            <input className="campo" placeholder="Tortas, Postres…" value={categoria} onChange={(e) => setCategoria(e.target.value)} />
          </div>
          <div>
            <label className="etiqueta">Descripción</label>
            <textarea className="campo" rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </div>

          {!editando && (
            <div className="rounded-lg border border-borde p-3">
              <p className="mb-2 text-xs font-semibold uppercase text-tinta-suave">Primera presentación</p>
              <div className="space-y-2">
                <input className="campo" placeholder="Nombre (Porción, Entera…)" value={presNombre} onChange={(e) => setPresNombre(e.target.value)} />
                <div className="flex gap-2">
                  <input className="campo flex-1" inputMode="numeric" placeholder="Precio" value={precio} onChange={(e) => setPrecio(e.target.value)} />
                  <select className="campo w-28" value={iva} onChange={(e) => setIva(e.target.value)}>
                    <option value="0">Sin IVA</option>
                    <option value="5">IVA 5%</option>
                    <option value="19">IVA 19%</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {editando && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
              Producto activo (visible en la tienda y vendible)
            </label>
          )}

          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>
        <div className="mt-5 flex gap-2">
          <button onClick={onCerrar} disabled={enviando} className="btn-plano flex-1">Cancelar</button>
          <button onClick={guardar} disabled={enviando} className="btn-marca flex-1">
            {enviando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
