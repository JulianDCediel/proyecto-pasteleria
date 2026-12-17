"use client";

import { useCallback, useEffect, useState } from "react";
import type { FilaStock, Sucursal } from "./tipos";

export default function PanelStock({ sucursales, sucursalFija }: { sucursales: Sucursal[]; sucursalFija: number | null }) {
  const [filas, setFilas] = useState<FilaStock[]>([]);
  const [sucursal, setSucursal] = useState<number | null>(sucursalFija);
  const [soloBajo, setSoloBajo] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    const q = new URLSearchParams();
    if (sucursal != null) q.set("sucursal_id", String(sucursal));
    if (soloBajo) q.set("bajo_minimo", "true");
    try {
      const r = await fetch(`/api/inventario/stock?${q.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el stock");
      setFilas(data.stock || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [sucursal, soloBajo]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const nombreSuc = (id: number) => sucursales.find((s) => s.id === id)?.nombre || `Sucursal ${id}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {sucursalFija == null && (
          <select className="campo max-w-xs" value={sucursal ?? ""} onChange={(e) => setSucursal(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Todas las sucursales</option>
            {sucursales.map((s) => (
              <option key={s.id} value={s.id}>{s.nombre}</option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={soloBajo} onChange={(e) => setSoloBajo(e.target.checked)} />
          Solo stock bajo
        </label>
        <button onClick={cargar} className="btn-plano text-sm">Actualizar</button>
      </div>

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && (
        filas.length === 0 ? (
          <p className="py-10 text-center text-sm text-tinta-suave">Sin registros de stock.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                  <th className="py-2 pr-4">Insumo</th>
                  <th className="py-2 pr-4">Sucursal</th>
                  <th className="py-2 pr-4 text-right">Cantidad</th>
                  <th className="py-2 pr-4 text-right">Mínimo</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => (
                  <tr key={i} className={`border-b border-borde ${f.bajo_minimo ? "bg-marca-50" : ""}`}>
                    <td className="py-2 pr-4 font-medium">{f.insumo}</td>
                    <td className="py-2 pr-4 text-tinta-suave">{nombreSuc(f.sucursal_id)}</td>
                    <td className={`py-2 pr-4 text-right font-semibold ${f.bajo_minimo ? "text-marca-600" : ""}`}>
                      {f.cantidad} {f.unidad_medida}
                    </td>
                    <td className="py-2 pr-4 text-right text-tinta-suave">{f.stock_minimo || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
