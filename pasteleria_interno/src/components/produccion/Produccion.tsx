"use client";

import { useCallback, useEffect, useState } from "react";
import { soloFecha } from "@/lib/formato";

interface ItemProducto { presentacion_id: number; producto: string; cantidad: number }
interface ItemInsumo {
  insumo_id: number;
  insumo: string;
  unidad_medida: string;
  requerido: number;
  stock_actual: number;
  faltante: number;
  bajo_minimo: boolean;
}
interface DiaPlan { fecha: string; pedidos: { id: number }[]; productos: ItemProducto[]; insumos: ItemInsumo[] }
interface SucursalPlan {
  id_sucursal: number;
  pedidos: number;
  unidades: number;
  dias: DiaPlan[];
  insumos_totales: ItemInsumo[];
}
interface Plan {
  desde: string;
  hasta: string;
  sucursales: SucursalPlan[];
}

function hoyISO(diasExtra = 0): string {
  const d = new Date(Date.now() + diasExtra * 86400000 - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

export default function Produccion() {
  const [desde, setDesde] = useState(hoyISO());
  const [hasta, setHasta] = useState(hoyISO(7));
  const [plan, setPlan] = useState<Plan | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch(`/api/produccion?desde=${desde}&hasta=${hasta}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el plan");
      setPlan(data.plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [desde, hasta]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="p-4 lg:p-6">
      <h1 className="mb-1 text-2xl font-bold">Plan de producción</h1>
      <p className="mb-4 text-sm text-tinta-suave">Lo que hay que preparar y los insumos que consume, según las recetas.</p>

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="etiqueta" htmlFor="desde">Desde</label>
          <input id="desde" type="date" className="campo" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="hasta">Hasta</label>
          <input id="hasta" type="date" className="campo" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <button onClick={cargar} className="btn-plano">Ver</button>
      </div>

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && plan && (
        plan.sucursales.length === 0 ? (
          <p className="py-10 text-center text-sm text-tinta-suave">No hay pedidos por preparar en ese rango.</p>
        ) : (
          <div className="space-y-6">
            {plan.sucursales.map((s) => (
              <div key={s.id_sucursal} className="tarjeta p-5">
                <p className="mb-4 font-bold">
                  Sucursal {s.id_sucursal} · {s.pedidos} pedidos · {s.unidades} unidades
                </p>

                {/* Insumos totales del rango */}
                {s.insumos_totales.length > 0 && (
                  <div className="mb-5">
                    <p className="etiqueta">Insumos a tener listos</p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                            <th className="py-2 pr-4">Insumo</th>
                            <th className="py-2 pr-4 text-right">Se necesita</th>
                            <th className="py-2 pr-4 text-right">En stock</th>
                            <th className="py-2 pr-4 text-right">Falta comprar</th>
                          </tr>
                        </thead>
                        <tbody>
                          {s.insumos_totales.map((i) => (
                            <tr key={i.insumo_id} className={`border-b border-borde ${i.faltante > 0 ? "bg-marca-50" : ""}`}>
                              <td className="py-2 pr-4 font-medium">{i.insumo}</td>
                              <td className="py-2 pr-4 text-right">{i.requerido} {i.unidad_medida}</td>
                              <td className="py-2 pr-4 text-right text-tinta-suave">{i.stock_actual}</td>
                              <td className={`py-2 pr-4 text-right font-semibold ${i.faltante > 0 ? "text-marca-600" : "text-ok"}`}>
                                {i.faltante > 0 ? `${i.faltante} ${i.unidad_medida}` : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Desglose por día */}
                <p className="etiqueta">Por día</p>
                <div className="space-y-3">
                  {s.dias.map((d) => (
                    <div key={d.fecha} className="rounded-lg border border-borde p-3">
                      <p className="mb-2 font-semibold">
                        {soloFecha(d.fecha)} · {d.pedidos.length} pedido(s)
                      </p>
                      <ul className="space-y-1 text-sm">
                        {d.productos.map((p) => (
                          <li key={p.presentacion_id} className="flex justify-between">
                            <span>{p.producto}</span>
                            <span className="font-semibold">{p.cantidad}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
