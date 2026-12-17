"use client";

import { useState } from "react";
import { fechaHora } from "@/lib/formato";
import type { Pedido } from "@/components/pedidos/tipos";
import { ESTADO_PREP, Badge } from "@/components/pedidos/estados";

interface Props {
  pedido: Pedido;
  atrasado: boolean;
  puedeOperar: boolean;
  onCambio: () => void;
}

export default function TarjetaCocina({ pedido, atrasado, puedeOperar, onCambio }: Props) {
  const [p, setP] = useState(pedido);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cambiar(estado: "EN_PREPARACION" | "LISTO") {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch(`/api/cocina/${p.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo actualizar");
      setP(data.pedido);
      // Al pasar a LISTO sale de la cola; refrescamos el tablero.
      if (estado === "LISTO") onCambio();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }

  const esListo = p.estado_preparacion === "LISTO";

  return (
    <div className={`tarjeta flex flex-col p-4 ${atrasado ? "border-marca" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold">Pedido #{p.id}</p>
          <p className="text-xs text-tinta-suave">
            {p.origen === "ECOMMERCE" ? "Web" : "Mostrador"}
            {p.tipo_entrega === "DOMICILIO" ? " · Domicilio" : " · Recoge"}
          </p>
        </div>
        <Badge info={ESTADO_PREP[p.estado_preparacion]} />
      </div>

      <p className={`mt-2 text-sm font-medium ${atrasado ? "text-marca-600" : "text-tinta"}`}>
        {p.fecha_entrega_programada ? `Entrega: ${fechaHora(p.fecha_entrega_programada)}` : "Venta directa (hoy)"}
      </p>

      <ul className="mt-3 flex-1 space-y-1 text-sm">
        {p.detalles.map((d) => (
          <li key={d.id} className="flex gap-2">
            <span className="font-bold text-marca">{d.cantidad}×</span>
            <span>{d.nombre_producto || `Producto ${d.presentacion_id}`}</span>
          </li>
        ))}
      </ul>

      {p.notas && (
        <p className="mt-3 rounded-lg bg-alerta/10 px-3 py-2 text-sm text-alerta">Nota: {p.notas}</p>
      )}

      {error && <p className="mt-2 text-xs font-semibold text-marca-600">{error}</p>}

      {puedeOperar && !esListo && (
        <div className="mt-4 flex gap-2">
          {p.estado_preparacion === "EN_ESPERA" && (
            <button onClick={() => cambiar("EN_PREPARACION")} disabled={cargando} className="btn-plano flex-1">
              Empezar
            </button>
          )}
          <button onClick={() => cambiar("LISTO")} disabled={cargando} className="btn-marca flex-1">
            {cargando ? "…" : "Marcar listo"}
          </button>
        </div>
      )}

      {esListo && (
        <p className="mt-4 rounded-lg bg-ok/10 px-3 py-2 text-center text-sm font-semibold text-ok">
          Listo · se avisó al cliente
        </p>
      )}
    </div>
  );
}
