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
interface PedidoDia {
  id: number;
  hora: string;
  tipo_entrega: string | null;
  direccion_entrega: string | null;
  estado_preparacion: string;
  notas: string | null;
  items: { producto: string; cantidad: number }[];
}
interface DiaPlan { fecha: string; pedidos: PedidoDia[]; productos: ItemProducto[] }
interface SucursalPlan {
  id_sucursal: number;
  pedidos: number;
  unidades: number;
  dias: DiaPlan[];
  productos_totales: ItemProducto[];
  insumos_totales: ItemInsumo[];
  presentaciones_sin_receta: number[];
  aviso: string | null;
}
interface Plan { desde: string; hasta: string; sucursales: SucursalPlan[] }
interface Sucursal { id: number; nombre: string; ciudad?: string | null }

const ESTADO: Record<string, { texto: string; clase: string }> = {
  EN_ESPERA: { texto: "Sin empezar", clase: "bg-crema text-tinta-suave" },
  EN_PREPARACION: { texto: "En preparación", clase: "bg-amber-100 text-amber-800" },
};

function hoyISO(diasExtra = 0): string {
  const d = new Date(Date.now() + diasExtra * 86400000 - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

function num(n: number): string {
  return Number(n.toFixed(2)).toLocaleString("es-CO");
}

export default function Produccion({ veTodas, miSucursal }: { veTodas: boolean; miSucursal: number | null }) {
  const [desde, setDesde] = useState(hoyISO());
  const [hasta, setHasta] = useState(hoyISO(7));
  const [sucursalFiltro, setSucursalFiltro] = useState<string>("");
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ayuda, setAyuda] = useState(false);

  useEffect(() => {
    fetch("/api/sucursales")
      .then((r) => r.json())
      .then((d) => setSucursales(d.sucursales || []))
      .catch(() => setSucursales([]));
  }, []);

  const nombreSucursal = (id: number) => {
    const s = sucursales.find((x) => x.id === id);
    return s ? s.nombre : `Sucursal ${id}`;
  };

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const params = new URLSearchParams({ desde, hasta });
      if (veTodas && sucursalFiltro) params.set("id_sucursal", sucursalFiltro);
      const r = await fetch(`/api/produccion?${params.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el plan");
      setPlan(data.plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [desde, hasta, sucursalFiltro, veTodas]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="p-4 lg:p-6">
      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Plan de producción</h1>
        <button onClick={() => setAyuda((a) => !a)} className="text-sm text-marca-600 underline underline-offset-2">
          {ayuda ? "Ocultar explicación" : "¿Cómo funciona?"}
        </button>
      </div>
      <p className="mb-4 text-sm text-tinta-suave">
        Pedidos por encargo que la cocina tiene pendientes y los insumos que van a usar.
        {!veTodas && miSucursal != null && <> Sucursal: <span className="font-semibold">{nombreSucursal(miSucursal)}</span>.</>}
      </p>

      {ayuda && (
        <div className="tarjeta mb-5 space-y-2 p-4 text-sm leading-relaxed">
          <p>
            Aquí aparecen los pedidos por encargo que ya tienen abono o están pagados, cuya fecha de entrega cae entre
            las fechas que elijas y que la cocina todavía no ha marcado como listos. No aparecen las ventas de vitrina,
            porque esos productos ya estaban hechos, ni los pedidos sin pagar, porque aún no son seguros.
          </p>
          <p>
            Con las recetas de cada producto se calcula cuánto de cada insumo se va a usar. El inventario descuenta los
            insumos en el momento en que el cliente paga o abona, así que la columna «Queda en bodega» ya tiene restado lo
            de estos pedidos. Si queda en negativo, esa cantidad es la que falta comprar para poder prepararlos.
          </p>
          <p>
            Cuando la cocina marca un pedido como listo en la pantalla de Cocina, sale de este plan.
          </p>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="etiqueta" htmlFor="desde">Desde</label>
          <input id="desde" type="date" className="campo" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="hasta">Hasta</label>
          <input id="hasta" type="date" className="campo" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        {veTodas && (
          <div>
            <label className="etiqueta" htmlFor="sucursal">Sucursal</label>
            <select id="sucursal" className="campo" value={sucursalFiltro} onChange={(e) => setSucursalFiltro(e.target.value)}>
              <option value="">Todas las sucursales</option>
              {sucursales.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}{s.ciudad ? ` · ${s.ciudad}` : ""}</option>
              ))}
            </select>
          </div>
        )}
        <button onClick={cargar} className="btn-plano">Actualizar</button>
      </div>

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && plan && (
        plan.sucursales.length === 0 ? (
          <p className="tarjeta py-10 text-center text-sm text-tinta-suave">
            No hay pedidos pendientes por preparar entre el {soloFecha(plan.desde)} y el {soloFecha(plan.hasta)}.
          </p>
        ) : (
          <div className="space-y-6">
            {plan.sucursales.map((s) => {
              const sinReceta = s.productos_totales.filter((p) => s.presentaciones_sin_receta?.includes(p.presentacion_id));
              const faltantes = s.insumos_totales.filter((i) => i.faltante > 0).length;
              return (
                <div key={s.id_sucursal} className="tarjeta p-5">
                  <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-lg font-bold">{nombreSucursal(s.id_sucursal)}</p>
                    <p className="text-sm text-tinta-suave">
                      {s.pedidos} pedido{s.pedidos === 1 ? "" : "s"} · {s.unidades} unidad{s.unidades === 1 ? "" : "es"}
                      {faltantes > 0 && (
                        <span className="ml-2 rounded-full bg-marca-50 px-2 py-0.5 text-xs font-semibold text-marca-600">
                          {faltantes} insumo{faltantes === 1 ? "" : "s"} por comprar
                        </span>
                      )}
                    </p>
                  </div>

                  {s.aviso && (
                    <p className="mb-4 rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">
                      {s.aviso}. Los productos se muestran, pero sin el cálculo de insumos.
                    </p>
                  )}

                  <div className="mb-5 grid gap-5 lg:grid-cols-[18rem_1fr]">
                    {/* Total a preparar */}
                    <div>
                      <p className="etiqueta">Total a preparar</p>
                      <ul className="divide-y divide-borde rounded-lg border border-borde text-sm">
                        {s.productos_totales.map((p) => (
                          <li key={p.presentacion_id} className="flex justify-between gap-3 px-3 py-2">
                            <span>{p.producto}</span>
                            <span className="font-semibold">{p.cantidad}</span>
                          </li>
                        ))}
                      </ul>
                      {sinReceta.length > 0 && (
                        <p className="mt-2 text-xs text-tinta-suave">
                          Sin receta (sus insumos no se cuentan): {sinReceta.map((p) => p.producto).join(", ")}.
                        </p>
                      )}
                    </div>

                    {/* Insumos */}
                    <div>
                      <p className="etiqueta">Insumos</p>
                      {s.insumos_totales.length === 0 ? (
                        <p className="text-sm text-tinta-suave">Ninguno de estos productos tiene receta registrada.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                                <th className="py-2 pr-4">Insumo</th>
                                <th className="py-2 pr-4 text-right">Se usa</th>
                                <th className="py-2 pr-4 text-right">Queda en bodega</th>
                                <th className="py-2 pr-4 text-right">Falta comprar</th>
                              </tr>
                            </thead>
                            <tbody>
                              {s.insumos_totales.map((i) => (
                                <tr key={i.insumo_id} className={`border-b border-borde ${i.faltante > 0 ? "bg-marca-50" : ""}`}>
                                  <td className="py-2 pr-4 font-medium">{i.insumo}</td>
                                  <td className="py-2 pr-4 text-right">{num(i.requerido)} {i.unidad_medida}</td>
                                  <td className={`py-2 pr-4 text-right ${i.stock_actual < 0 ? "font-semibold text-marca-600" : i.bajo_minimo ? "text-amber-700" : "text-tinta-suave"}`}>
                                    {num(i.stock_actual)} {i.unidad_medida}
                                    {i.stock_actual >= 0 && i.bajo_minimo && <span className="ml-1 text-xs">(bajo mínimo)</span>}
                                  </td>
                                  <td className={`py-2 pr-4 text-right font-semibold ${i.faltante > 0 ? "text-marca-600" : "text-ok"}`}>
                                    {i.faltante > 0 ? `${num(i.faltante)} ${i.unidad_medida}` : "Alcanza"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Por día */}
                  <p className="etiqueta">Pedidos por día de entrega</p>
                  <div className="space-y-3">
                    {s.dias.map((d) => (
                      <div key={d.fecha} className="rounded-lg border border-borde p-3">
                        <p className="mb-2 font-semibold">
                          {soloFecha(d.fecha)} · {d.pedidos.length} pedido{d.pedidos.length === 1 ? "" : "s"}
                        </p>
                        <ul className="space-y-2 text-sm">
                          {d.pedidos.map((p) => {
                            const est = ESTADO[p.estado_preparacion] || { texto: p.estado_preparacion, clase: "bg-crema" };
                            return (
                              <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-borde pb-2 last:border-0 last:pb-0">
                                <div className="min-w-0">
                                  <p>
                                    <span className="font-semibold">#{p.id}</span>
                                    <span className="text-tinta-suave"> · {p.hora} · {p.tipo_entrega === "DOMICILIO" ? "Domicilio" : "Recoge en tienda"}</span>
                                  </p>
                                  <p className="text-tinta-suave">
                                    {p.items.map((it) => `${it.cantidad}× ${it.producto}`).join(", ")}
                                  </p>
                                  {p.notas && <p className="text-xs text-amber-800">Nota: {p.notas}</p>}
                                </div>
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${est.clase}`}>{est.texto}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
