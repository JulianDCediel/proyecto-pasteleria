"use client";

import { useCallback, useEffect, useState } from "react";
import { fechaHora } from "@/lib/formato";
import ModalPuntos from "./ModalPuntos";
import ModalEditarCliente from "./ModalEditarCliente";
import ModalEliminarCliente from "./ModalEliminarCliente";

interface Perfil {
  id: string;
  nombre: string | null;
  telefono: string | null;
  tipo_documento?: string | null;
  numero_documento?: string | null;
  direccion_envio_principal: string | null;
  ciudad: string | null;
  puntos_acumulados: number;
  puntos_historicos: number | null;
  nivel: string | null;
  puntos_para_siguiente_nivel: number | null;
  fecha_nacimiento: string | null;
  recibir_promociones_whatsapp: boolean;
  fecha_registro: string;
}

interface Movimiento {
  id: number;
  tipo: string;
  puntos: number;
  saldo_resultante: number;
  pedido_id: number | null;
  nota: string | null;
  fecha: string;
}

const NIVELES = ["BRONCE", "PLATA", "ORO"] as const;

const COLOR_NIVEL: Record<string, string> = {
  BRONCE: "bg-amber-100 text-amber-800",
  PLATA: "bg-slate-100 text-slate-700",
  ORO: "bg-yellow-100 text-yellow-800",
};

const TIPO_LABEL: Record<string, string> = {
  ACUMULACION: "Ganó puntos",
  CANJE: "Canjeó",
  AJUSTE: "Ajuste",
  REVERSION: "Reversión",
};

function etiquetaMovimiento(tipo: string): string {
  return TIPO_LABEL[tipo.toUpperCase()] || tipo;
}

export default function Clientes({ puedeAjustar }: { puedeAjustar: boolean }) {
  const [q, setQ] = useState("");
  const [nivel, setNivel] = useState("");
  const [lista, setLista] = useState<Perfil[]>([]);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [errorLista, setErrorLista] = useState<string | null>(null);

  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null);

  const [modal, setModal] = useState<"canjear" | "ajuste" | "editar" | "eliminar" | null>(null);

  const cargarLista = useCallback(async () => {
    setCargandoLista(true);
    setErrorLista(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (nivel) params.set("nivel", nivel);
      const r = await fetch(`/api/clientes?${params.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el directorio");
      setLista(data.clientes || []);
    } catch (e) {
      setErrorLista(e instanceof Error ? e.message : "Error");
    } finally {
      setCargandoLista(false);
    }
  }, [q, nivel]);

  const cargarDetalle = useCallback(async (id: string) => {
    setCargandoDetalle(true);
    setErrorDetalle(null);
    try {
      const r = await fetch(`/api/clientes/${id}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el cliente");
      setPerfil(data.perfil);
      setMovimientos(data.puntos || []);
    } catch (e) {
      setErrorDetalle(e instanceof Error ? e.message : "Error");
      setPerfil(null);
      setMovimientos([]);
    } finally {
      setCargandoDetalle(false);
    }
  }, []);

  // Buscar con pequeño retardo mientras se escribe.
  useEffect(() => {
    const t = setTimeout(cargarLista, 300);
    return () => clearTimeout(t);
  }, [cargarLista]);

  useEffect(() => {
    if (seleccionado) cargarDetalle(seleccionado);
  }, [seleccionado, cargarDetalle]);

  function abrir(id: string) {
    setSeleccionado(id);
  }

  function trasModal() {
    setModal(null);
    if (seleccionado) cargarDetalle(seleccionado);
    cargarLista(); // el nombre o teléfono pudo cambiar en el directorio
  }

  function trasEliminar() {
    setModal(null);
    setSeleccionado(null);
    setPerfil(null);
    setMovimientos([]);
    cargarLista();
  }

  return (
    <div className="p-4 lg:p-6">
      <h1 className="mb-1 text-2xl font-bold">Clientes</h1>
      <p className="mb-4 text-sm text-tinta-suave">Directorio de clientes: datos de contacto, puntos, nivel e historial.</p>

      <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
        {/* ---------------- Directorio ---------------- */}
        <div className="tarjeta flex flex-col p-4">
          <div className="mb-3 space-y-2">
            <input
              className="campo"
              placeholder="Buscar por nombre, teléfono, ciudad o id…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="flex gap-1">
              <button
                onClick={() => setNivel("")}
                className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold ${nivel === "" ? "bg-marca-600 text-white" : "bg-crema text-tinta-suave"}`}
              >
                Todos
              </button>
              {NIVELES.map((n) => (
                <button
                  key={n}
                  onClick={() => setNivel(n)}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold ${nivel === n ? "bg-marca-600 text-white" : "bg-crema text-tinta-suave"}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {cargandoLista && <p className="py-6 text-center text-sm text-tinta-suave">Cargando…</p>}
            {errorLista && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{errorLista}</p>}
            {!cargandoLista && !errorLista && lista.length === 0 && (
              <p className="py-6 text-center text-sm text-tinta-suave">Sin resultados.</p>
            )}
            <ul className="space-y-1">
              {lista.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => abrir(c.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                      seleccionado === c.id ? "bg-marca-50 ring-1 ring-marca-200" : "hover:bg-crema"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.nombre || c.telefono || "Cliente sin nombre"}</span>
                      <span className="block truncate text-xs text-tinta-suave">
                        {c.telefono || "Sin teléfono"} · {c.puntos_acumulados} pts
                      </span>
                    </span>
                    {c.nivel && (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${COLOR_NIVEL[c.nivel] || "bg-crema text-tinta-suave"}`}>
                        {c.nivel}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* ---------------- Detalle ---------------- */}
        <div className="tarjeta p-5">
          {!seleccionado && (
            <p className="py-16 text-center text-sm text-tinta-suave">Elige un cliente para ver su ficha.</p>
          )}
          {seleccionado && cargandoDetalle && <p className="py-16 text-center text-sm text-tinta-suave">Cargando…</p>}
          {seleccionado && errorDetalle && (
            <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{errorDetalle}</p>
          )}

          {seleccionado && !cargandoDetalle && perfil && (
            <>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold">{perfil.nombre || "Cliente sin nombre"}</p>
                  <p className="text-sm text-tinta-suave">
                    {perfil.numero_documento ? `${perfil.tipo_documento || "CC"} ${perfil.numero_documento} · ` : ""}
                    {perfil.telefono || "Sin teléfono"} · {perfil.ciudad || "Sin ciudad"}
                  </p>
                  <p className="text-sm text-tinta-suave">Cliente desde {fechaHora(perfil.fecha_registro)}</p>
                  <p className="mt-0.5 text-xs text-tinta-suave">ID {perfil.id}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => setModal("canjear")} className="btn-marca">Canjear</button>
                  {puedeAjustar && (
                    <button onClick={() => setModal("ajuste")} className="btn-plano">Ajustar</button>
                  )}
                  <button onClick={() => setModal("editar")} className="btn-plano">Editar</button>
                  {puedeAjustar && (
                    <button
                      onClick={() => setModal("eliminar")}
                      className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              </div>

              {/* Tarjetas de puntos y nivel */}
              <div className="mb-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-marca-50 p-4">
                  <p className="text-xs uppercase text-tinta-suave">Puntos disponibles</p>
                  <p className="text-2xl font-bold text-marca-600">{perfil.puntos_acumulados}</p>
                </div>
                <div className="rounded-xl bg-crema p-4">
                  <p className="text-xs uppercase text-tinta-suave">Acumulados en total</p>
                  <p className="text-2xl font-bold">{perfil.puntos_historicos ?? 0}</p>
                </div>
                <div className="rounded-xl bg-crema p-4">
                  <p className="text-xs uppercase text-tinta-suave">Nivel</p>
                  <p className="mt-1">
                    <span className={`rounded-full px-3 py-1 text-sm font-bold ${COLOR_NIVEL[perfil.nivel || ""] || "bg-white text-tinta-suave"}`}>
                      {perfil.nivel || "—"}
                    </span>
                  </p>
                </div>
              </div>

              {/* Progreso al siguiente nivel */}
              {perfil.nivel !== "ORO" && perfil.puntos_para_siguiente_nivel != null && (
                <div className="mb-5 rounded-lg border border-borde p-3 text-sm">
                  {perfil.puntos_para_siguiente_nivel > 0 ? (
                    <p>
                      Le faltan <span className="font-bold text-marca-600">{perfil.puntos_para_siguiente_nivel}</span> puntos para subir de nivel.
                    </p>
                  ) : (
                    <p className="text-ok">Listo para subir de nivel.</p>
                  )}
                </div>
              )}

              {/* WhatsApp promociones */}
              {(perfil.direccion_envio_principal || perfil.fecha_nacimiento) && (
                <p className="mb-2 text-sm text-tinta-suave">
                  {perfil.direccion_envio_principal && <>Dirección: {perfil.direccion_envio_principal}</>}
                  {perfil.direccion_envio_principal && perfil.fecha_nacimiento && " · "}
                  {perfil.fecha_nacimiento && <>Cumpleaños: {perfil.fecha_nacimiento}</>}
                </p>
              )}
              <p className="mb-5 text-sm text-tinta-suave">
                Promociones por WhatsApp:{" "}
                <span className={perfil.recibir_promociones_whatsapp ? "font-semibold text-ok" : "text-tinta-suave"}>
                  {perfil.recibir_promociones_whatsapp ? "Sí acepta" : "No acepta"}
                </span>
              </p>

              {/* Historial de movimientos */}
              <p className="etiqueta">Historial de puntos</p>
              {movimientos.length === 0 ? (
                <p className="py-4 text-sm text-tinta-suave">Sin movimientos todavía.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                        <th className="py-2 pr-4">Fecha</th>
                        <th className="py-2 pr-4">Movimiento</th>
                        <th className="py-2 pr-4">Detalle</th>
                        <th className="py-2 pr-4 text-right">Puntos</th>
                        <th className="py-2 pr-4 text-right">Saldo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movimientos.map((m) => (
                        <tr key={m.id} className="border-b border-borde">
                          <td className="py-2 pr-4 text-tinta-suave">{fechaHora(m.fecha)}</td>
                          <td className="py-2 pr-4 font-medium">{etiquetaMovimiento(m.tipo)}</td>
                          <td className="py-2 pr-4 text-tinta-suave">
                            {m.nota || (m.pedido_id ? `Pedido #${m.pedido_id}` : "—")}
                          </td>
                          <td className={`py-2 pr-4 text-right font-semibold ${m.puntos >= 0 ? "text-ok" : "text-marca-600"}`}>
                            {m.puntos >= 0 ? `+${m.puntos}` : m.puntos}
                          </td>
                          <td className="py-2 pr-4 text-right text-tinta-suave">{m.saldo_resultante}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {modal === "editar" && perfil && seleccionado && (
        <ModalEditarCliente clienteId={seleccionado} datos={perfil} onCerrar={() => setModal(null)} onHecho={trasModal} />
      )}
      {modal === "eliminar" && perfil && seleccionado && (
        <ModalEliminarCliente
          clienteId={seleccionado}
          nombre={perfil.nombre || perfil.telefono || "este cliente"}
          onCerrar={() => setModal(null)}
          onHecho={trasEliminar}
        />
      )}
      {(modal === "canjear" || modal === "ajuste") && perfil && seleccionado && (
        <ModalPuntos
          clienteId={seleccionado}
          modo={modal}
          disponibles={perfil.puntos_acumulados}
          onCerrar={() => setModal(null)}
          onHecho={trasModal}
        />
      )}
    </div>
  );
}
