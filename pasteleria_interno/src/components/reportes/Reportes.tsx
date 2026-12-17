"use client";

import { useCallback, useEffect, useState } from "react";
import { cop } from "@/lib/formato";
import { descargarCSV } from "@/lib/csv";
import { GraficoColumnas, BarrasHorizontales, GraficoDona } from "./Graficas";

interface Sucursal { id: number; nombre: string; ciudad?: string | null }

interface PorOrigen { origen: string; pedidos: number; vendido: number }
interface PorMetodo { metodo_pago: string; pagos: number; total: number }
interface Resumen {
  pedidos: number;
  vendido: number;
  cobrado: number;
  por_cobrar: number;
  ticket_promedio: number;
  por_origen: PorOrigen[];
  por_metodo_pago: PorMetodo[];
  pedidos_sin_pago: number;
  pedidos_anulados: number;
}
interface TopProducto { presentacion_id: number; producto: string; unidades: number; ingresos: number }
interface DiaVenta { fecha: string; pedidos: number; vendido: number }

interface Datos {
  resumen: Resumen;
  topProductos: TopProducto[];
  porDia: DiaVenta[];
}

function hoyISO(diasExtra = 0): string {
  const d = new Date(Date.now() + diasExtra * 86400000 - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

const ORIGEN_LABEL: Record<string, string> = { POS: "Mostrador", WEB: "Tienda web", WHATSAPP: "WhatsApp" };

export default function Reportes({ sucursalFija }: { sucursalFija: number | null }) {
  const [desde, setDesde] = useState(hoyISO(-30));
  const [hasta, setHasta] = useState(hoyISO());
  const [sucursal, setSucursal] = useState<string>(sucursalFija != null ? String(sucursalFija) : "");
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sucursalFija != null) return; // sucursal fija por token: no mostramos selector
    (async () => {
      const r = await fetch("/api/sucursales");
      const data = await r.json();
      if (r.ok) setSucursales(data.sucursales || []);
    })().catch(() => {});
  }, [sucursalFija]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      // El backend compara con fecha_creacion; mandamos el día completo.
      params.set("desde", `${desde}T00:00:00`);
      params.set("hasta", `${hasta}T23:59:59`);
      if (sucursal) params.set("id_sucursal", sucursal);
      const r = await fetch(`/api/reportes?${params.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudieron cargar los reportes");
      setDatos(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [desde, hasta, sucursal]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const r = datos?.resumen;
  const sufijo = `${desde}_a_${hasta}`;

  // --- Exportaciones CSV (listas para abrir en Power BI / Excel) ---
  function exportarVentasPorDia() {
    if (!datos) return;
    descargarCSV(
      `ventas_por_dia_${sufijo}`,
      [
        { clave: "fecha", titulo: "Fecha" },
        { clave: "pedidos", titulo: "Pedidos" },
        { clave: "vendido", titulo: "Vendido" },
      ],
      datos.porDia,
    );
  }

  function exportarTopProductos() {
    if (!datos) return;
    descargarCSV(
      `productos_vendidos_${sufijo}`,
      [
        { clave: "producto", titulo: "Producto" },
        { clave: "unidades", titulo: "Unidades" },
        { clave: "ingresos", titulo: "Ingresos" },
      ],
      datos.topProductos,
    );
  }

  function exportarResumen() {
    if (!r) return;
    // Un CSV "ancho" con el resumen + aperturas por canal y medio de pago, en formato largo (ideal para Power BI).
    const filas: Record<string, unknown>[] = [
      { seccion: "Resumen", concepto: "Vendido", valor: r.vendido },
      { seccion: "Resumen", concepto: "Cobrado", valor: r.cobrado },
      { seccion: "Resumen", concepto: "Por cobrar", valor: r.por_cobrar },
      { seccion: "Resumen", concepto: "Ticket promedio", valor: r.ticket_promedio },
      { seccion: "Resumen", concepto: "Pedidos pagados/abonados", valor: r.pedidos },
      { seccion: "Resumen", concepto: "Pedidos sin pago", valor: r.pedidos_sin_pago },
      { seccion: "Resumen", concepto: "Pedidos anulados", valor: r.pedidos_anulados },
      ...r.por_origen.map((o) => ({ seccion: "Canal", concepto: ORIGEN_LABEL[o.origen] || o.origen, valor: o.vendido })),
      ...r.por_metodo_pago.map((m) => ({ seccion: "Medio de pago", concepto: m.metodo_pago, valor: m.total })),
    ];
    descargarCSV(
      `resumen_ventas_${sufijo}`,
      [
        { clave: "seccion", titulo: "Seccion" },
        { clave: "concepto", titulo: "Concepto" },
        { clave: "valor", titulo: "Valor" },
      ],
      filas,
    );
  }

  return (
    <div className="p-4 lg:p-6">
      <h1 className="mb-1 text-2xl font-bold">Reportes de ventas</h1>
      <p className="mb-4 text-sm text-tinta-suave">Lo vendido y cobrado en el periodo que elijas.</p>

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="etiqueta" htmlFor="desde">Desde</label>
          <input id="desde" type="date" className="campo" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="hasta">Hasta</label>
          <input id="hasta" type="date" className="campo" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        {sucursalFija == null && (
          <div>
            <label className="etiqueta" htmlFor="suc">Sucursal</label>
            <select id="suc" className="campo" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
              <option value="">Todas</option>
              {sucursales.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        )}
        <button onClick={cargar} className="btn-marca">Ver</button>
      </div>

      {/* Exportar para Power BI / Excel */}
      {!cargando && !error && datos && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-borde bg-white p-3">
          <span className="text-sm font-semibold">Exportar CSV</span>
          <span className="mr-1 text-xs text-tinta-suave">(para Power BI o Excel)</span>
          <button onClick={exportarResumen} className="btn-plano text-xs">Resumen</button>
          <button onClick={exportarVentasPorDia} className="btn-plano text-xs">Ventas por día</button>
          <button onClick={exportarTopProductos} className="btn-plano text-xs">Productos vendidos</button>
        </div>
      )}

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && r && (
        <div className="space-y-6">
          {/* Tarjetas resumen */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="tarjeta p-4">
              <p className="text-xs uppercase text-tinta-suave">Vendido</p>
              <p className="text-2xl font-bold">{cop(r.vendido)}</p>
            </div>
            <div className="tarjeta p-4">
              <p className="text-xs uppercase text-tinta-suave">Cobrado</p>
              <p className="text-2xl font-bold text-ok">{cop(r.cobrado)}</p>
            </div>
            <div className="tarjeta p-4">
              <p className="text-xs uppercase text-tinta-suave">Por cobrar</p>
              <p className="text-2xl font-bold text-marca-600">{cop(r.por_cobrar)}</p>
            </div>
            <div className="tarjeta p-4">
              <p className="text-xs uppercase text-tinta-suave">Ticket promedio</p>
              <p className="text-2xl font-bold">{cop(r.ticket_promedio)}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-sm text-tinta-suave">
            <span>{r.pedidos} pedidos pagados o abonados</span>
            <span>· {r.pedidos_sin_pago} sin pago</span>
            <span>· {r.pedidos_anulados} anulados</span>
          </div>

          {/* Ventas por día (gráfico de columnas) */}
          <div className="tarjeta p-5">
            <p className="mb-3 font-bold">Ventas por día</p>
            <GraficoColumnas datos={datos.porDia.map((d) => ({ etiqueta: d.fecha.slice(5), valor: d.vendido }))} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Canal de venta (dona) */}
            <div className="tarjeta p-5">
              <p className="mb-3 font-bold">Por canal de venta</p>
              <GraficoDona datos={r.por_origen.map((o) => ({ etiqueta: ORIGEN_LABEL[o.origen] || o.origen, valor: o.vendido }))} />
            </div>

            {/* Medio de pago (dona) */}
            <div className="tarjeta p-5">
              <p className="mb-3 font-bold">Por medio de pago</p>
              <GraficoDona datos={r.por_metodo_pago.map((m) => ({ etiqueta: m.metodo_pago, valor: m.total }))} />
            </div>
          </div>

          {/* Top productos (barras horizontales) */}
          <div className="tarjeta p-5">
            <p className="mb-3 font-bold">Productos más vendidos</p>
            <BarrasHorizontales
              datos={datos.topProductos.map((t) => ({
                etiqueta: t.producto,
                valor: t.ingresos,
                detalle: `${t.unidades} u · ${cop(t.ingresos)}`,
              }))}
            />
          </div>
        </div>
      )}
    </div>
  );
}
