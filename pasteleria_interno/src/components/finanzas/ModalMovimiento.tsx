"use client";

import { useEffect, useState } from "react";

interface Sucursal { id: number; nombre: string }

interface Props {
  sucursales: Sucursal[];
  onCerrar: () => void;
  onHecho: () => void;
}

// Registra un gasto o ingreso manual (lo que no viene de una venta: arriendo, servicios, aportes...).
export default function ModalMovimiento({ sucursales, onCerrar, onHecho }: Props) {
  const [tipo, setTipo] = useState<"EGRESO" | "INGRESO">("EGRESO");
  const [categoria, setCategoria] = useState("");
  const [monto, setMonto] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [sucursal, setSucursal] = useState("");
  const [metodo, setMetodo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Al cambiar a INGRESO/EGRESO limpiamos la categoría para no mezclar.
  useEffect(() => {
    setCategoria("");
  }, [tipo]);

  async function guardar() {
    setError(null);
    const montoNum = Number(monto.replace(/[^\d]/g, ""));
    if (!categoria.trim()) return setError("Indica la categoría (arriendo, servicios, ventas…).");
    if (!montoNum) return setError("Indica el monto.");
    setEnviando(true);
    try {
      const r = await fetch("/api/finanzas/movimientos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo,
          categoria: categoria.trim(),
          monto: montoNum,
          descripcion: descripcion.trim() || null,
          sucursal_id: sucursal ? Number(sucursal) : null,
          metodo_pago: metodo.trim() || null,
        }),
      });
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
        <h3 className="mb-4 text-lg font-bold">Nuevo movimiento</h3>
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              onClick={() => setTipo("EGRESO")}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${tipo === "EGRESO" ? "bg-marca-600 text-white" : "bg-crema text-tinta-suave"}`}
            >
              Gasto (egreso)
            </button>
            <button
              onClick={() => setTipo("INGRESO")}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${tipo === "INGRESO" ? "bg-ok text-white" : "bg-crema text-tinta-suave"}`}
            >
              Ingreso
            </button>
          </div>
          <div>
            <label className="etiqueta">Categoría</label>
            <input className="campo" placeholder="Arriendo, servicios, insumos…" value={categoria} onChange={(e) => setCategoria(e.target.value)} />
          </div>
          <div>
            <label className="etiqueta">Monto</label>
            <input className="campo text-lg" inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} />
          </div>
          <div>
            <label className="etiqueta">Descripción (opcional)</label>
            <textarea className="campo" rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Sucursal (opcional)</label>
              <select className="campo" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
                <option value="">General</option>
                {sucursales.map((s) => (
                  <option key={s.id} value={s.id}>{s.nombre}</option>
                ))}
              </select>
            </div>
            <div className="w-40">
              <label className="etiqueta">Medio</label>
              <select className="campo" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                <option value="">Sin especificar</option>
                <option value="EFECTIVO">Efectivo</option>
                <option value="TRANSFERENCIA">Transferencia</option>
              </select>
            </div>
          </div>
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
