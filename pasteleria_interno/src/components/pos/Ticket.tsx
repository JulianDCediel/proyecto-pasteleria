"use client";

import { cop } from "@/lib/formato";
import type { LineaTicket, Cliente } from "./tipos";

interface Sucursal {
  id: number;
  nombre: string;
  ciudad?: string | null;
}

interface Props {
  lineas: LineaTicket[];
  cliente: Cliente;
  total: number;
  unidades: number;
  mostrarSelectorSucursal: boolean;
  sucursales: Sucursal[];
  sucursalElegida: number | null;
  onElegirSucursal: (id: number | null) => void;
  onCambiarCantidad: (presentacionId: number, cantidad: number) => void;
  onVaciar: () => void;
  onCobrar: () => void;
  onCambiarCliente: () => void;
  onAbrirPantalla?: () => void;
}

export default function Ticket({
  lineas,
  cliente,
  total,
  unidades,
  mostrarSelectorSucursal,
  sucursales,
  sucursalElegida,
  onElegirSucursal,
  onCambiarCantidad,
  onVaciar,
  onCobrar,
  onCambiarCliente,
  onAbrirPantalla,
}: Props) {
  const faltaSucursal = mostrarSelectorSucursal && sucursalElegida == null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-borde p-4">
        <h2 className="text-lg font-bold">Venta actual</h2>
        <div className="flex items-center gap-3">
          {onAbrirPantalla && (
            <button
              onClick={onAbrirPantalla}
              title="Abre la pantalla que ve el cliente. Llévala al monitor del cliente y ponla en pantalla completa."
              className="rounded-md border border-borde px-2 py-1 text-xs font-medium text-tinta-suave hover:border-marca hover:text-marca"
            >
              🖥 Pantalla cliente
            </button>
          )}
          {lineas.length > 0 && (
            <button onClick={onVaciar} className="text-sm font-medium text-tinta-suave hover:text-marca">
              Vaciar
            </button>
          )}
        </div>
      </div>

      {mostrarSelectorSucursal && (
        <div className="border-b border-borde px-4 py-3">
          <label className="etiqueta" htmlFor="sucursal-pos">Sucursal</label>
          <select
            id="sucursal-pos"
            className="campo"
            value={sucursalElegida ?? ""}
            onChange={(e) => onElegirSucursal(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Elige una sucursal…</option>
            {sucursales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
                {s.ciudad ? ` · ${s.ciudad}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <button
        onClick={onCambiarCliente}
        className="flex items-center justify-between border-b border-borde px-4 py-3 text-left hover:bg-panel"
      >
        <div>
          <p className="text-xs uppercase tracking-wide text-tinta-suave">Cliente</p>
          <p className="text-sm font-semibold">{cliente.nombre || "Consumidor final"}</p>
        </div>
        <span className="text-sm font-medium text-marca">Cambiar</span>
      </button>

      <div className="flex-1 overflow-y-auto">
        {lineas.length === 0 ? (
          <p className="p-6 text-center text-sm text-tinta-suave">
            Toca un producto para agregarlo a la venta.
          </p>
        ) : (
          <ul className="divide-y divide-borde">
            {lineas.map((l) => (
              <li key={l.presentacionId} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{l.productoNombre}</p>
                    <p className="text-xs text-tinta-suave">{l.presentacionNombre}</p>
                  </div>
                  <span className="whitespace-nowrap text-sm font-bold">{cop(l.precio * l.cantidad)}</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Boton onClick={() => onCambiarCantidad(l.presentacionId, l.cantidad - 1)}>−</Boton>
                  <span className="w-8 text-center text-sm font-semibold">{l.cantidad}</span>
                  <Boton onClick={() => onCambiarCantidad(l.presentacionId, l.cantidad + 1)}>+</Boton>
                  <span className="ml-auto text-xs text-tinta-suave">{cop(l.precio)} c/u</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-borde p-4">
        <div className="mb-3 flex items-end justify-between">
          <span className="text-base">Total</span>
          <span className="text-2xl font-extrabold">{cop(total)}</span>
        </div>
        <p className="mb-3 text-xs text-tinta-suave">
          {unidades} {unidades === 1 ? "producto" : "productos"}
        </p>
        {faltaSucursal && lineas.length > 0 && (
          <p className="mb-3 rounded-lg bg-marca-50 px-3 py-2 text-xs text-marca-600">
            Elige la sucursal antes de cobrar.
          </p>
        )}
        <button
          onClick={onCobrar}
          disabled={lineas.length === 0 || faltaSucursal}
          className="btn-marca w-full py-3 text-base"
        >
          Cobrar {total > 0 ? cop(total) : ""}
        </button>
      </div>
    </div>
  );
}

function Boton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-borde text-lg font-bold text-tinta hover:border-marca hover:text-marca"
    >
      {children}
    </button>
  );
}
