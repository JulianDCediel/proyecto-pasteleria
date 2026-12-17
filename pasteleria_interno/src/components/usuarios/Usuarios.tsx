"use client";

import { useCallback, useEffect, useState } from "react";
import ModalUsuario, { type Usuario } from "./ModalUsuario";

interface Sucursal { id: number; nombre: string }

// Roles que requieren sucursal asignada (personal de tienda).
const ROLES_CON_SUCURSAL = ["VENDEDOR", "PASTELERA"];

const COLOR_ROL: Record<string, string> = {
  CEO: "bg-purple-100 text-purple-700",
  GERENTE: "bg-blue-100 text-blue-700",
  CONTADOR: "bg-teal-100 text-teal-700",
  PASTELERA: "bg-amber-100 text-amber-800",
  VENDEDOR: "bg-marca-50 text-marca-600",
  CLIENTE: "bg-slate-100 text-slate-600",
};

export default function Usuarios({ esCEO }: { esCEO: boolean }) {
  // Un GERENTE no puede crear/asignar CEO ni GERENTE. El backend lo valida; aquí ajustamos las opciones.
  const rolesDisponibles = esCEO
    ? ["CEO", "GERENTE", "CONTADOR", "PASTELERA", "VENDEDOR", "CLIENTE"]
    : ["CONTADOR", "PASTELERA", "VENDEDOR", "CLIENTE"];

  const [q, setQ] = useState("");
  const [rolFiltro, setRolFiltro] = useState("");
  const [soloActivos, setSoloActivos] = useState(true);
  const [lista, setLista] = useState<Usuario[]>([]);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editar, setEditar] = useState<Usuario | null>(null);
  const [nuevo, setNuevo] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/sucursales");
      const data = await r.json();
      if (r.ok) setSucursales(data.sucursales || []);
    })().catch(() => {});
  }, []);

  const nombreSucursal = useCallback(
    (id: number | null) => (id == null ? "—" : sucursales.find((s) => s.id === id)?.nombre || `Sucursal ${id}`),
    [sucursales],
  );

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set("q", q.trim());
      if (rolFiltro) qs.set("rol", rolFiltro);
      if (soloActivos) qs.set("activo", "true");
      const r = await fetch(`/api/usuarios?${qs.toString()}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudieron cargar los usuarios");
      setLista(data.usuarios || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [q, rolFiltro, soloActivos]);

  useEffect(() => {
    const t = setTimeout(cargar, 300);
    return () => clearTimeout(t);
  }, [cargar]);

  async function cambiarEstado(u: Usuario) {
    const accion = u.is_active ? "desactivar" : "reactivar";
    if (!window.confirm(`¿Seguro que quieres ${accion} a ${u.nombre || u.email}?`)) return;
    try {
      const r = await fetch(`/api/usuarios/${u.id}/estado`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activo: !u.is_active }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cambiar el estado");
      cargar();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    }
  }

  // Un GERENTE no puede editar/desactivar a un CEO o GERENTE.
  function puedeTocar(u: Usuario): boolean {
    return esCEO || !["CEO", "GERENTE"].includes(u.rol);
  }

  return (
    <div className="p-4 lg:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Usuarios</h1>
        <button onClick={() => setNuevo(true)} className="btn-marca text-sm">Nuevo usuario</button>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <input className="campo max-w-xs" placeholder="Buscar por nombre, correo o teléfono…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="campo w-40" value={rolFiltro} onChange={(e) => setRolFiltro(e.target.value)}>
          <option value="">Todos los roles</option>
          {["CEO", "GERENTE", "CONTADOR", "PASTELERA", "VENDEDOR", "CLIENTE"].map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-tinta-suave">
          <input type="checkbox" checked={soloActivos} onChange={(e) => setSoloActivos(e.target.checked)} />
          Solo activos
        </label>
      </div>

      {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
      {error && <div className="tarjeta p-4 text-sm text-marca-600">{error}</div>}

      {!cargando && !error && (
        <div className="tarjeta p-5">
          {lista.length === 0 ? (
            <p className="py-8 text-center text-sm text-tinta-suave">Sin usuarios.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-borde text-left text-xs uppercase text-tinta-suave">
                    <th className="py-2 pr-4">Nombre</th>
                    <th className="py-2 pr-4">Correo</th>
                    <th className="py-2 pr-4">Rol</th>
                    <th className="py-2 pr-4">Sucursal</th>
                    <th className="py-2 pr-4">Estado</th>
                    <th className="py-2 pr-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((u) => (
                    <tr key={u.id} className={`border-b border-borde ${!u.is_active ? "opacity-50" : ""}`}>
                      <td className="py-2 pr-4 font-medium">{u.nombre || "—"}</td>
                      <td className="py-2 pr-4 text-tinta-suave">{u.email}</td>
                      <td className="py-2 pr-4">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_ROL[u.rol] || "bg-crema text-tinta-suave"}`}>
                          {u.rol}
                        </span>
                      </td>
                      <td className="py-2 pr-4 text-tinta-suave">{nombreSucursal(u.id_sucursal)}</td>
                      <td className="py-2 pr-4">
                        {u.is_active ? <span className="text-ok">Activo</span> : <span className="text-tinta-suave">Inactivo</span>}
                      </td>
                      <td className="py-2 pr-4 text-right">
                        {puedeTocar(u) && (
                          <div className="flex justify-end gap-2">
                            <button onClick={() => setEditar(u)} className="rounded-md border border-borde px-2 py-1 text-xs hover:border-marca">
                              Editar
                            </button>
                            <button
                              onClick={() => cambiarEstado(u)}
                              className={`rounded-md border border-borde px-2 py-1 text-xs hover:border-marca ${u.is_active ? "text-marca-600" : "text-ok"}`}
                            >
                              {u.is_active ? "Desactivar" : "Reactivar"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {(nuevo || editar) && (
        <ModalUsuario
          usuario={editar}
          rolesDisponibles={rolesDisponibles}
          rolesConSucursal={ROLES_CON_SUCURSAL}
          sucursales={sucursales}
          onCerrar={() => { setNuevo(false); setEditar(null); }}
          onHecho={() => { setNuevo(false); setEditar(null); cargar(); }}
        />
      )}
    </div>
  );
}
