"use client";

import { useCallback, useEffect, useState } from "react";
import type { Sucursal } from "./tipos";
import PanelEmpleados from "./PanelEmpleados";
import PanelSucursales from "./PanelSucursales";

type Pestana = "empleados" | "sucursales";

export default function RecursosHumanos() {
  const [pestana, setPestana] = useState<Pestana>("empleados");
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);

  // Lista completa de sucursales (admin), compartida por ambas pestañas.
  const cargarSucursales = useCallback(async () => {
    try {
      const r = await fetch("/api/rrhh/sucursales");
      const data = await r.json();
      if (r.ok) setSucursales(data.sucursales || []);
    } catch {
      /* el panel de empleados mostrará el error de su propia carga */
    }
  }, []);

  useEffect(() => {
    cargarSucursales();
  }, [cargarSucursales]);

  const PESTANAS: { clave: Pestana; texto: string }[] = [
    { clave: "empleados", texto: "Empleados" },
    { clave: "sucursales", texto: "Sucursales y calendario" },
  ];

  return (
    <div className="p-4 lg:p-6">
      <h1 className="mb-3 text-2xl font-bold">Recursos humanos</h1>
      <div className="mb-5 flex gap-2">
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

      {pestana === "empleados" && <PanelEmpleados sucursales={sucursales} />}
      {pestana === "sucursales" && <PanelSucursales sucursales={sucursales} onCambioSucursales={cargarSucursales} />}
    </div>
  );
}
