"use client";

import { useEffect, useState } from "react";
import type { Empleado, Sucursal, UsuarioLite } from "./tipos";

interface Props {
  empleado: Empleado | null; // null = nuevo
  sucursales: Sucursal[];
  onCerrar: () => void;
  onHecho: () => void;
}

const TIPOS_DOC = ["CC", "CE", "PASAPORTE", "TI"];
const TIPOS_CONTRATO = ["Indefinido", "Fijo", "Obra o labor", "Aprendizaje"];

export default function ModalEmpleado({ empleado, sucursales, onCerrar, onHecho }: Props) {
  const editando = !!empleado;

  // Al crear hay que enlazar un usuario existente (user_id).
  const [usuarios, setUsuarios] = useState<UsuarioLite[]>([]);
  const [userId, setUserId] = useState(empleado?.user_id || "");

  const [nombres, setNombres] = useState(empleado?.nombres || "");
  const [apellidos, setApellidos] = useState(empleado?.apellidos || "");
  const [tipoDoc, setTipoDoc] = useState(empleado?.tipo_documento || "CC");
  const [numeroDoc, setNumeroDoc] = useState(empleado?.numero_documento || "");
  const [email, setEmail] = useState(empleado?.email || "");
  const [telefono, setTelefono] = useState(empleado?.telefono || "");
  const [cargo, setCargo] = useState(empleado?.cargo || "");
  const [salario, setSalario] = useState(empleado ? String(empleado.salario) : "");
  const [tipoContrato, setTipoContrato] = useState(empleado?.tipo_contrato || "Indefinido");
  const [eps, setEps] = useState(empleado?.eps || "");
  const [arl, setArl] = useState(empleado?.arl || "");
  const [sucursal, setSucursal] = useState(empleado?.id_sucursal != null ? String(empleado.id_sucursal) : "");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (editando) return;
    (async () => {
      // Solo personal (no clientes) para enlazar al empleado.
      const r = await fetch("/api/usuarios?activo=true");
      const data = await r.json();
      if (r.ok) setUsuarios((data.usuarios || []).filter((u: UsuarioLite) => u.rol !== "CLIENTE"));
    })().catch(() => {});
  }, [editando]);

  async function guardar() {
    setError(null);
    const salarioNum = Number(salario.replace(/[^\d]/g, ""));
    if (!editando && !userId) return setError("Elige el usuario a enlazar.");
    if (!nombres.trim() || !apellidos.trim()) return setError("Nombres y apellidos son obligatorios.");
    if (!numeroDoc.trim() || numeroDoc.trim().length < 5) return setError("El documento es obligatorio (mínimo 5 dígitos).");
    if (!cargo.trim()) return setError("Indica el cargo.");
    if (!salarioNum) return setError("Indica el salario.");

    const cuerpo = {
      nombres: nombres.trim(),
      apellidos: apellidos.trim(),
      tipo_documento: tipoDoc,
      numero_documento: numeroDoc.trim(),
      email: email.trim() || null,
      telefono: telefono.trim() || null,
      cargo: cargo.trim(),
      salario: salarioNum,
      tipo_contrato: tipoContrato,
      eps: eps.trim() || null,
      arl: arl.trim() || null,
      id_sucursal: sucursal ? Number(sucursal) : null,
    };

    setEnviando(true);
    try {
      let r: Response;
      if (editando) {
        r = await fetch(`/api/empleados/${empleado!.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cuerpo),
        });
      } else {
        r = await fetch("/api/empleados", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ user_id: userId, ...cuerpo }),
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
      <div className="relative flex max-h-[88vh] w-full max-w-lg flex-col rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold">{editando ? "Editar empleado" : "Nuevo empleado"}</h3>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {!editando && (
            <div>
              <label className="etiqueta">Usuario a enlazar</label>
              <select className="campo" value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">Elegir usuario…</option>
                {usuarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre || u.email} · {u.rol}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-tinta-suave">El empleado se vincula a una cuenta de usuario existente.</p>
            </div>
          )}

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Nombres</label>
              <input className="campo" value={nombres} onChange={(e) => setNombres(e.target.value)} />
            </div>
            <div className="flex-1">
              <label className="etiqueta">Apellidos</label>
              <input className="campo" value={apellidos} onChange={(e) => setApellidos(e.target.value)} />
            </div>
          </div>

          <div className="flex gap-2">
            <div className="w-32">
              <label className="etiqueta">Tipo doc.</label>
              <select className="campo" value={tipoDoc} onChange={(e) => setTipoDoc(e.target.value)}>
                {TIPOS_DOC.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="flex-1">
              <label className="etiqueta">Documento</label>
              <input className="campo" value={numeroDoc} onChange={(e) => setNumeroDoc(e.target.value)} />
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Correo</label>
              <input className="campo" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="flex-1">
              <label className="etiqueta">Teléfono</label>
              <input className="campo" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Cargo</label>
              <input className="campo" placeholder="Vendedor, Pastelero…" value={cargo} onChange={(e) => setCargo(e.target.value)} />
            </div>
            <div className="w-40">
              <label className="etiqueta">Salario</label>
              <input className="campo" inputMode="numeric" value={salario} onChange={(e) => setSalario(e.target.value)} />
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">Tipo de contrato</label>
              <select className="campo" value={tipoContrato} onChange={(e) => setTipoContrato(e.target.value)}>
                {TIPOS_CONTRATO.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="flex-1">
              <label className="etiqueta">Sucursal</label>
              <select className="campo" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
                <option value="">Sin asignar</option>
                {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="etiqueta">EPS</label>
              <input className="campo" value={eps} onChange={(e) => setEps(e.target.value)} />
            </div>
            <div className="flex-1">
              <label className="etiqueta">ARL</label>
              <input className="campo" value={arl} onChange={(e) => setArl(e.target.value)} />
            </div>
          </div>

          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={onCerrar} disabled={enviando} className="btn-plano flex-1">Cancelar</button>
          <button onClick={guardar} disabled={enviando} className="btn-marca flex-1">
            {enviando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
