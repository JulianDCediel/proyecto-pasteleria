"use client";

import { useEffect, useState } from "react";
import type { Sucursal } from "./tipos";
import PanelInsumos from "./PanelInsumos";
import PanelStock from "./PanelStock";
import PanelKardex from "./PanelKardex";

type Pestana = "insumos" | "stock" | "kardex";

export default function Inventario({ puedeEditar, sucursalFija }: { puedeEditar: boolean; sucursalFija: number | null }) {
  const [pestana, setPestana] = useState<Pestana>("stock");
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/sucursales");
      const data = await r.json();
      if (r.ok) setSucursales(data.sucursales || []);
    })().catch(() => {});
  }, []);

  const PESTANAS: { clave: Pestana; texto: string }[] = [
    { clave: "stock", texto: "Stock" },
    { clave: "insumos", texto: "Insumos" },
    { clave: "kardex", texto: "Movimientos" },
  ];

  return (
    <div className="flex h-screen flex-col">
      <div className="border-b border-borde bg-white px-4 py-3 lg:px-6">
        <h1 className="text-2xl font-bold">Inventario</h1>
        <div className="mt-3 flex gap-2">
          {PESTANAS.map((p) => (
            <button
              key={p.clave}
              onClick={() => setPestana(p.clave)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                pestana === p.clave ? "bg-tinta text-white" : "border border-borde text-tinta hover:border-marca"
              }`}
            >
              {p.texto}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 lg:p-6">
        {pestana === "stock" && <PanelStock sucursales={sucursales} sucursalFija={sucursalFija} />}
        {pestana === "insumos" && (
          <PanelInsumos puedeEditar={puedeEditar} sucursales={sucursales} sucursalFija={sucursalFija} />
        )}
        {pestana === "kardex" && <PanelKardex sucursales={sucursales} sucursalFija={sucursalFija} />}
      </div>
    </div>
  );
}
