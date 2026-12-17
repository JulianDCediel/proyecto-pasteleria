"use client";

import { useCallback, useEffect, useState } from "react";
import type { Insumo, Sucursal } from "./tipos";

interface Props {
  puedeEditar: boolean;
  sucursales: Sucursal[];
  sucursalFija: number | null;
}

type Modal =
  | { tipo: "crear" }
  | { tipo: "editar"; insumo: Insumo }
  | { tipo: "comprar"; insumo: Insumo }
  | { tipo: "ajuste"; insumo: Insumo }
  | null;

export default function PanelInsumos({ puedeEditar, sucursales, sucursalFija }: Props) {
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [q, setQ] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch(`/api/inventario/insumos?q=${encodeURIComponent(q)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudieron cargar los insumos");
      setInsumos(data.insumos || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(cargar, 300);
    return () => clearTimeout(t);
  }, [cargar]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input className="campo max-w-xs" placeholder="Buscar insumo…" value={q} onChange={(e) => setQ(e.target.value)} />
        {puedeEditar && (
          <button onClick={() => setModal({ tipo: "crear" })} className="btn-marca text-sm">
            Nuevo insumo
          </button>
        )}
      </div>

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                <th className="py-2 pr-4">Insumo</th>
                <th className="py-2 pr-4">Unidad</th>
                <th className="py-2 pr-4 text-right">Stock mínimo</th>
                <th className="py-2 pr-4">Estado</th>
                {puedeEditar && <th className="py-2 pr-4 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {insumos.map((i) => (
                <tr key={i.id} className="border-b border-borde">
                  <td className="py-2 pr-4 font-medium">{i.nombre}</td>
                  <td className="py-2 pr-4 text-tinta-suave">{i.unidad_medida}</td>
                  <td className="py-2 pr-4 text-right">{i.stock_minimo || "—"}</td>
                  <td className="py-2 pr-4">
                    {i.activo ? (
                      <span className="text-ok">Activo</span>
                    ) : (
                      <span className="text-tinta-suave">Inactivo</span>
                    )}
                  </td>
                  {puedeEditar && (
                    <td className="py-2 pr-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Mini onClick={() => setModal({ tipo: "comprar", insumo: i })}>Comprar</Mini>
                        <Mini onClick={() => setModal({ tipo: "ajuste", insumo: i })}>Ajustar</Mini>
                        <Mini onClick={() => setModal({ tipo: "editar", insumo: i })}>Editar</Mini>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {insumos.length === 0 && <p className="py-10 text-center text-sm text-tinta-suave">Sin insumos.</p>}
        </div>
      )}

      {modal && (
        <ModalInsumo
          modal={modal}
          sucursales={sucursales}
          sucursalFija={sucursalFija}
          onCerrar={() => setModal(null)}
          onHecho={() => {
            setModal(null);
            cargar();
          }}
        />
      )}
    </div>
  );
}

function Mini({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="rounded-md border border-borde px-2 py-1 text-xs font-medium text-tinta hover:border-marca hover:text-marca">
      {children}
    </button>
  );
}

function ModalInsumo({
  modal,
  sucursales,
  sucursalFija,
  onCerrar,
  onHecho,
}: {
  modal: NonNullable<Modal>;
  sucursales: Sucursal[];
  sucursalFija: number | null;
  onCerrar: () => void;
  onHecho: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Campos de insumo
  const insumo = "insumo" in modal ? modal.insumo : null;
  const [nombre, setNombre] = useState(insumo?.nombre || "");
  const [unidad, setUnidad] = useState(insumo?.unidad_medida || "g");
  const [minimo, setMinimo] = useState(String(insumo?.stock_minimo ?? ""));
  const [activo, setActivo] = useState(insumo?.activo ?? true);

  // Campos de compra / ajuste
  const [sucursal, setSucursal] = useState<number | null>(sucursalFija ?? (sucursales[0]?.id ?? null));
  const [cantidad, setCantidad] = useState("");
  const [nota, setNota] = useState("");

  const titulo = {
    crear: "Nuevo insumo",
    editar: "Editar insumo",
    comprar: `Registrar compra · ${insumo?.nombre}`,
    ajuste: `Conteo físico · ${insumo?.nombre}`,
  }[modal.tipo];

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      let r: Response;
      if (modal.tipo === "crear") {
        r = await fetch("/api/inventario/insumos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, unidad_medida: unidad, stock_minimo: Number(minimo) || 0 }),
        });
      } else if (modal.tipo === "editar") {
        r = await fetch(`/api/inventario/insumos/${insumo!.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, unidad_medida: unidad, stock_minimo: Number(minimo) || 0, activo }),
        });
      } else if (modal.tipo === "comprar") {
        r = await fetch(`/api/inventario/insumos/${insumo!.id}/comprar`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sucursal_id: sucursal, cantidad_comprada: Number(cantidad) || 0, nota: nota || null }),
        });
      } else {
        r = await fetch(`/api/inventario/insumos/${insumo!.id}/ajuste`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sucursal_id: sucursal, cantidad_real: Number(cantidad) || 0, nota: nota || null }),
        });
      }
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo guardar");
      onHecho();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  const esInsumo = modal.tipo === "crear" || modal.tipo === "editar";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={enviando ? undefined : onCerrar} />
      <div className="relative w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold">{titulo}</h3>
        <div className="space-y-3">
          {esInsumo ? (
            <>
              <div>
                <label className="etiqueta">Nombre</label>
                <input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="etiqueta">Unidad</label>
                  <input className="campo" placeholder="g, ml, unidad…" value={unidad} onChange={(e) => setUnidad(e.target.value)} />
                </div>
                <div className="flex-1">
                  <label className="etiqueta">Stock mínimo</label>
                  <input className="campo" inputMode="numeric" value={minimo} onChange={(e) => setMinimo(e.target.value)} />
                </div>
              </div>
              {modal.tipo === "editar" && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
                  Activo
                </label>
              )}
            </>
          ) : (
            <>
              {sucursalFija == null && (
                <div>
                  <label className="etiqueta">Sucursal</label>
                  <select className="campo" value={sucursal ?? ""} onChange={(e) => setSucursal(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">Elige…</option>
                    {sucursales.map((s) => (
                      <option key={s.id} value={s.id}>{s.nombre}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="etiqueta">
                  {modal.tipo === "comprar" ? "Cantidad que entra" : "Cantidad real contada"}
                </label>
                <input className="campo text-lg" inputMode="numeric" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
              </div>
              <div>
                <label className="etiqueta">Nota (opcional)</label>
                <input className="campo" value={nota} onChange={(e) => setNota(e.target.value)} />
              </div>
            </>
          )}

          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>
        <div className="mt-5 flex gap-2">
          <button onClick={onCerrar} disabled={enviando} className="btn-plano flex-1">Cancelar</button>
          <button onClick={enviar} disabled={enviando} className="btn-marca flex-1">
            {enviando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
