"use client";

import { useRef, useState } from "react";
import type { ImagenProducto, Producto } from "./tipos";

interface Props {
  producto: Producto;
  onCerrar: () => void;
  onHecho: () => void; // recarga el catálogo si hubo cambios
}

// Sube y quita las fotos de un producto. Trabaja contra el backend al vuelo.
export default function ModalImagenes({ producto, onCerrar, onHecho }: Props) {
  const [imagenes, setImagenes] = useState<ImagenProducto[]>(producto.imagenes || []);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [huboCambios, setHuboCambios] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function subir(archivo: File) {
    setError(null);
    if (!archivo.type.startsWith("image/")) {
      setError("El archivo debe ser una imagen.");
      return;
    }
    setSubiendo(true);
    try {
      const fd = new FormData();
      fd.append("file", archivo);
      const r = await fetch(`/api/catalogo/productos/${producto.id}/imagen`, { method: "POST", body: fd });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo subir la imagen");
      setImagenes(data.producto?.imagenes || []);
      setHuboCambios(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSubiendo(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function quitar(img: ImagenProducto) {
    setError(null);
    if (!window.confirm("¿Quitar esta imagen?")) return;
    setSubiendo(true);
    try {
      const r = await fetch(`/api/catalogo/imagenes/${img.id}`, { method: "DELETE" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo quitar");
      setImagenes((prev) => prev.filter((i) => i.id !== img.id));
      setHuboCambios(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSubiendo(false);
    }
  }

  function cerrar() {
    if (huboCambios) onHecho();
    else onCerrar();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={subiendo ? undefined : cerrar} />
      <div className="relative flex max-h-[85vh] w-full max-w-md flex-col rounded-xl bg-white p-5 shadow-xl">
        <h3 className="text-lg font-bold">Fotos</h3>
        <p className="mb-4 text-sm text-tinta-suave">{producto.nombre}. Se verán en la tienda web.</p>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {imagenes.length === 0 ? (
            <p className="rounded-lg bg-crema px-3 py-6 text-center text-sm text-tinta-suave">
              Este producto todavía no tiene fotos.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {imagenes.map((img) => (
                <div key={img.id} className="group relative aspect-square overflow-hidden rounded-lg border border-borde">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                  <button
                    onClick={() => quitar(img)}
                    disabled={subiendo}
                    className="absolute right-1 top-1 rounded-md bg-white/90 px-1.5 py-0.5 text-xs font-semibold text-marca-600 shadow hover:bg-white"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 border-t border-borde pt-4">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) subir(f);
            }}
          />
          <button onClick={() => inputRef.current?.click()} disabled={subiendo} className="btn-marca w-full">
            {subiendo ? "Subiendo…" : "Agregar foto"}
          </button>
          {error && <p className="mt-3 rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>

        <div className="mt-4 flex justify-end">
          <button onClick={cerrar} disabled={subiendo} className="btn-plano">Listo</button>
        </div>
      </div>
    </div>
  );
}
