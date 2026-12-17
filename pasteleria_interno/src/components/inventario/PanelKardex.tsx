"use client";

import { useCallback, useEffect, useState } from "react";
import { fechaHora } from "@/lib/formato";
import type { Insumo, Movimiento, Sucursal } from "./tipos";

const TIPO: Record<string, string> = {
  COMPRA: "Compra",
  VENTA: "Venta",
  DEVOLUCION: "Devolución",
  AJUSTE: "Ajuste",
};

export default function PanelKardex({ sucursales, sucursalFija }: { sucursales: Sucursal[]; sucursalFija: number | null }) {
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [insumoId, setInsumoId] = useState<number | null>(null);
  const [movs, setMovs] = useState<Movimiento[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/inventario/insumos");
      const data = await r.json();
      if (r.ok) setInsumos(data.insumos || []);
    })().catch(() => {});
  }, []);

  const cargar = useCallback(async () => {
    if (insumoId == null) {
      setMovs([]);
      return;
    }
    setCargando(true);
    setError(null);
    const q = new URLSearchParams({ insumo_id: String(insumoId) });
    if (sucursalFija != null) q.set("sucursal_id", String(sucursalFija));
    try {
      const r = await fetch(`/api/inventario/movimientos?${q.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el kardex");
      setMovs(data.movimientos || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [insumoId, sucursalFija]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const nombreSuc = (id: number) => sucursales.find((s) => s.id === id)?.nombre || `Suc. ${id}`;

  return (
    <div>
      <div className="mb-4 max-w-xs">
        <label className="etiqueta" htmlFor="insumo-kardex">Insumo</label>
        <select id="insumo-kardex" className="campo" value={insumoId ?? ""} onChange={(e) => setInsumoId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Elige un insumo…</option>
          {insumos.map((i) => (
            <option key={i.id} value={i.id}>{i.nombre}</option>
          ))}
        </select>
      </div>

      {insumoId == null && <p className="text-sm text-tinta-suave">Elige un insumo para ver sus movimientos.</p>}
      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {insumoId != null && !cargando && !error && (
        movs.length === 0 ? (
          <p className="py-10 text-center text-sm text-tinta-suave">Sin movimientos.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                  <th className="py-2 pr-4">Fecha</th>
                  <th className="py-2 pr-4">Tipo</th>
                  <th className="py-2 pr-4">Sucursal</th>
                  <th className="py-2 pr-4 text-right">Cantidad</th>
                  <th className="py-2 pr-4 text-right">Saldo</th>
                  <th className="py-2 pr-4">Referencia</th>
                </tr>
              </thead>
              <tbody>
                {movs.map((m) => (
                  <tr key={m.id} className="border-b border-borde">
                    <td className="py-2 pr-4 whitespace-nowrap text-tinta-suave">{fechaHora(m.fecha)}</td>
                    <td className="py-2 pr-4">{TIPO[m.tipo] || m.tipo}</td>
                    <td className="py-2 pr-4 text-tinta-suave">{nombreSuc(m.sucursal_id)}</td>
                    <td className={`py-2 pr-4 text-right font-semibold ${m.cantidad < 0 ? "text-marca-600" : "text-ok"}`}>
                      {m.cantidad > 0 ? "+" : ""}{m.cantidad}
                    </td>
                    <td className="py-2 pr-4 text-right">{m.saldo_resultante}</td>
                    <td className="py-2 pr-4 text-tinta-suave">{m.referencia || m.nota || "—"}</td>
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
