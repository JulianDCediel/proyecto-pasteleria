"use client";

import { useState } from "react";

interface Sucursal { id: number; nombre: string }
export interface Usuario {
  id: string;
  email: string;
  rol: string;
  is_active: boolean;
  id_sucursal: number | null;
  nombre: string | null;
  telefono: string | null;
}

interface Props {
  usuario: Usuario | null; // null = nuevo
  rolesDisponibles: string[]; // los que el admin actual puede asignar
  rolesConSucursal: string[]; // roles que requieren sucursal (VENDEDOR, PASTELERA)
  sucursales: Sucursal[];
  onCerrar: () => void;
  onHecho: () => void;
}

export default function ModalUsuario({ usuario, rolesDisponibles, rolesConSucursal, sucursales, onCerrar, onHecho }: Props) {
  const editando = !!usuario;
  const [nombre, setNombre] = useState(usuario?.nombre || "");
  const [email, setEmail] = useState(usuario?.email || "");
  const [telefono, setTelefono] = useState(usuario?.telefono || "");
  const [password, setPassword] = useState("");
  const [rol, setRol] = useState(usuario?.rol || rolesDisponibles[0] || "VENDEDOR");
  const [sucursal, setSucursal] = useState(usuario?.id_sucursal != null ? String(usuario.id_sucursal) : "");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const requiereSucursal = rolesConSucursal.includes(rol);

  async function guardar() {
    setError(null);
    if (!editando && (!email.trim() || !password)) return setError("El correo y la contraseña son obligatorios.");
    if (!editando && password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres, con letras y números.");
    if (requiereSucursal && !sucursal) return setError("Este rol necesita una sucursal asignada.");
    setEnviando(true);
    try {
      let r: Response;
      const sucursalVal = sucursal ? Number(sucursal) : null;
      if (editando) {
        r = await fetch(`/api/usuarios/${usuario!.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre: nombre || null, telefono: telefono || null, rol, id_sucursal: sucursalVal }),
        });
      } else {
        r = await fetch("/api/usuarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password, nombre: nombre || null, telefono: telefono || null, rol, id_sucursal: sucursalVal }),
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={enviando ? undefined : onCerrar} />
      <div className="relative w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold">{editando ? "Editar usuario" : "Nuevo usuario"}</h3>
        <div className="space-y-3">
          <div>
            <label className="etiqueta">Nombre</label>
            <input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div>
            <label className="etiqueta">Correo</label>
            <input className="campo disabled:bg-crema" type="email" value={email} disabled={editando} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {!editando && (
            <div>
              <label className="etiqueta">Contraseña</label>
              <input className="campo" type="password" placeholder="Mínimo 8, con letras y números" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          )}
          <div>
            <label className="etiqueta">Teléfono</label>
            <input className="campo" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Rol</label>
              <select className="campo" value={rol} onChange={(e) => setRol(e.target.value)}>
                {rolesDisponibles.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="etiqueta">Sucursal{requiereSucursal ? "" : " (opcional)"}</label>
              <select className="campo" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
                <option value="">Sin asignar</option>
                {sucursales.map((s) => (
                  <option key={s.id} value={s.id}>{s.nombre}</option>
                ))}
              </select>
            </div>
          </div>
          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>
        <div className="mt-5 flex gap-2">
          <button onClick={onCerrar} disabled={enviando} className="btn-plano flex-1">Cancelar</button>
          <button onClick={guardar} disabled={enviando} className="btn-marca flex-1">
            {enviando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
