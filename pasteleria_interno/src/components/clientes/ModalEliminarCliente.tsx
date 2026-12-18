"use client";

import { useState } from "react";

interface Props {
  clienteId: string;
  nombre: string;
  onCerrar: () => void;
  onHecho: () => void;
}

// Confirmación para eliminar un cliente. Se borran sus datos personales y su cuenta;
// los pedidos y facturas se conservan porque la contabilidad los exige.
export default function ModalEliminarCliente({ clienteId, nombre, onCerrar, onHecho }: Props) {
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const listo = confirmacion.trim().toUpperCase() === "ELIMINAR";

  async function eliminar() {
    setError(null);
    setEnviando(true);
    try {
      const r = await fetch(`/api/clientes/${clienteId}`, { method: "DELETE" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo eliminar");
      onHecho();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={enviando ? undefined : onCerrar} />
      <div className="relative w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-1 text-lg font-bold">Eliminar a {nombre}</h3>
        <p className="mb-3 text-sm text-tinta-suave">Esta acción no se puede deshacer.</p>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
          <li>Se borran su nombre, correo, teléfono, dirección y cumpleaños, y su cuenta queda cerrada.</li>
          <li>Sus reseñas quedan publicadas como «Cliente».</li>
          <li>Sus pedidos y facturas se conservan, sin datos personales, porque la contabilidad los exige.</li>
        </ul>
        <label className="etiqueta">Escribe ELIMINAR para confirmar</label>
        <input className="campo" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} />
        {error && <p className="mt-3 rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button onClick={onCerrar} disabled={enviando} className="btn-plano flex-1">Cancelar</button>
          <button
            onClick={eliminar}
            disabled={!listo || enviando}
            className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {enviando ? "Eliminando…" : "Eliminar cliente"}
          </button>
        </div>
      </div>
    </div>
  );
}
