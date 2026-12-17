"use client";

import { useCallback, useEffect, useState } from "react";
import type { Pedido } from "@/components/pedidos/tipos";
import TarjetaCocina from "./TarjetaCocina";

interface Tablero {
  atrasados: Pedido[];
  hoy: Pedido[];
  manana: Pedido[];
  proximos: Pedido[];
  sin_fecha: Pedido[];
}

type Pestana = "hoy" | "manana" | "proximos";

const VACIO: Tablero = { atrasados: [], hoy: [], manana: [], proximos: [], sin_fecha: [] };

export default function TableroCocina({ puedeOperar }: { puedeOperar: boolean }) {
  const [tablero, setTablero] = useState<Tablero>(VACIO);
  const [pestana, setPestana] = useState<Pestana>("hoy");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const r = await fetch("/api/cocina");
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar la cocina");
      setTablero({ ...VACIO, ...data });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    // La cocina es una pantalla "viva": se refresca sola cada 30 s.
    const t = setInterval(cargar, 30000);
    return () => clearInterval(t);
  }, [cargar]);

  // En "Para hoy" se muestran también los atrasados arriba, porque son lo más urgente.
  const deHoy = [...tablero.atrasados, ...tablero.hoy, ...tablero.sin_fecha];
  const vistas: Record<Pestana, { lista: Pedido[]; vacio: string }> = {
    hoy: { lista: deHoy, vacio: "No hay nada para preparar hoy." },
    manana: { lista: tablero.manana, vacio: "No hay encargos para mañana." },
    proximos: { lista: tablero.proximos, vacio: "No hay encargos más adelante." },
  };

  const PESTANAS: { clave: Pestana; texto: string; conteo: number }[] = [
    { clave: "hoy", texto: "Para hoy", conteo: deHoy.length },
    { clave: "manana", texto: "Para mañana", conteo: tablero.manana.length },
    { clave: "proximos", texto: "Próximos", conteo: tablero.proximos.length },
  ];

  const vista = vistas[pestana];

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between border-b border-borde bg-white px-4 py-3 lg:px-6">
        <h1 className="text-2xl font-bold">Cocina</h1>
        <button onClick={cargar} className="btn-plano text-sm">Actualizar</button>
      </div>

      <div className="flex gap-2 border-b border-borde bg-white px-4 py-3 lg:px-6">
        {PESTANAS.map((p) => (
          <button
            key={p.clave}
            onClick={() => setPestana(p.clave)}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              pestana === p.clave ? "bg-tinta text-white" : "border border-borde text-tinta hover:border-marca"
            }`}
          >
            {p.texto}
            {p.conteo > 0 && (
              <span
                className={`rounded-full px-1.5 text-xs ${
                  pestana === p.clave ? "bg-white/25" : "bg-marca-50 text-marca-600"
                }`}
              >
                {p.conteo}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 lg:p-6">
        {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
        {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

        {!cargando && !error && (
          <>
            {pestana === "hoy" && tablero.atrasados.length > 0 && (
              <p className="mb-3 rounded-lg bg-marca-50 px-3 py-2 text-sm font-medium text-marca-600">
                {tablero.atrasados.length} pedido(s) atrasado(s): su fecha de entrega ya pasó.
              </p>
            )}
            {vista.lista.length === 0 ? (
              <p className="py-10 text-center text-sm text-tinta-suave">{vista.vacio}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {vista.lista.map((p) => (
                  <TarjetaCocina
                    key={p.id}
                    pedido={p}
                    atrasado={tablero.atrasados.some((a) => a.id === p.id)}
                    puedeOperar={puedeOperar}
                    onCambio={cargar}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
