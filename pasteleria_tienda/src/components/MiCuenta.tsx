"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import BotonSalir from "./BotonSalir";

interface Cuenta {
  id: string;
  email: string;
  nombre?: string | null;
  telefono?: string | null;
  tipo_documento?: string | null;
  numero_documento?: string | null;
}
interface Perfil {
  telefono?: string | null;
  direccion_envio_principal?: string | null;
  ciudad?: string | null;
  fecha_nacimiento?: string | null;
  recibir_promociones_whatsapp?: boolean;
  puntos_acumulados?: number;
  nivel?: string | null;
  puntos_para_siguiente_nivel?: number | null;
}

const COLOR_NIVEL: Record<string, string> = {
  BRONCE: "bg-amber-100 text-amber-800",
  PLATA: "bg-slate-100 text-slate-700",
  ORO: "bg-yellow-100 text-yellow-800",
};

export default function MiCuenta({ nombreInicial, email }: { nombreInicial: string; email: string }) {
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [perfil, setPerfil] = useState<Perfil | null>(null);

  const [nombre, setNombre] = useState(nombreInicial);
  const [telefono, setTelefono] = useState("");
  const [tipoDoc, setTipoDoc] = useState("CC");
  const [numDoc, setNumDoc] = useState("");
  const [direccion, setDireccion] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [nacimiento, setNacimiento] = useState("");
  const [promos, setPromos] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/mi-cuenta");
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "No se pudo cargar tu cuenta");
        const c: Cuenta = data.cuenta;
        const p: Perfil | null = data.perfil;
        setNombre(c.nombre || "");
        setTelefono(c.telefono || p?.telefono || "");
        setTipoDoc(c.tipo_documento || "CC");
        setNumDoc(c.numero_documento || "");
        setDireccion(p?.direccion_envio_principal || "");
        setCiudad(p?.ciudad || "");
        setNacimiento(p?.fecha_nacimiento || "");
        setPromos(!!p?.recibir_promociones_whatsapp);
        setPerfil(p);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error");
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  async function guardar() {
    setError(null);
    setOk(false);
    setGuardando(true);
    try {
      const r = await fetch("/api/mi-cuenta", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: nombre.trim() || null,
          telefono: telefono.trim() || null,
          tipo_documento: tipoDoc,
          numero_documento: numDoc.trim(),
          direccion_envio_principal: direccion.trim() || null,
          ciudad: ciudad.trim() || null,
          fecha_nacimiento: nacimiento || null,
          recibir_promociones_whatsapp: promos,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo guardar");
      setPerfil(data.perfil);
      setOk(true);
      setTimeout(() => setOk(false), 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setGuardando(false);
    }
  }

  const inicial = (nombre || email)[0]?.toUpperCase() || "🍰";

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      {/* Cabecera con avatar */}
      <div className="tarjeta mb-5 overflow-hidden">
        <div className="h-20 bg-gradient-to-r from-rosa to-rosa-600" />
        <div className="px-6 pb-5">
          <div className="-mt-9 mb-3 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-rosa-100 text-2xl font-bold text-rosa">
            {inicial}
          </div>
          <h1 className="text-xl font-bold">{nombre || "Mi cuenta"}</h1>
          <p className="text-sm text-tinta-suave">{email}</p>

          {perfil && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-rosa-50 px-3 py-1 text-sm font-semibold text-rosa-600">
                ⭐ {perfil.puntos_acumulados ?? 0} puntos
              </span>
              {perfil.nivel && (
                <span className={`rounded-full px-3 py-1 text-sm font-bold ${COLOR_NIVEL[perfil.nivel] || "bg-panel text-tinta-suave"}`}>
                  Nivel {perfil.nivel}
                </span>
              )}
              {perfil.nivel !== "ORO" && perfil.puntos_para_siguiente_nivel ? (
                <span className="text-xs text-tinta-suave">
                  Te faltan {perfil.puntos_para_siguiente_nivel} para subir de nivel
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Formulario */}
      <div className="tarjeta p-6">
        <h2 className="mb-4 text-lg font-bold">Mis datos</h2>
        {cargando ? (
          <p className="text-sm text-tinta-suave">Cargando…</p>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="etiqueta">Nombre</label>
              <input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex-1">
                <label className="etiqueta">Teléfono</label>
                <input className="campo" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
              </div>
              <div className="flex-1">
                <label className="etiqueta">Ciudad</label>
                <input className="campo" value={ciudad} onChange={(e) => setCiudad(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="etiqueta">Documento (opcional, para tu factura electrónica)</label>
              <div className="grid grid-cols-[8.5rem_1fr] gap-2">
                <select className="campo" value={tipoDoc} onChange={(e) => setTipoDoc(e.target.value)}>
                  <option value="CC">Cédula</option>
                  <option value="NIT">NIT</option>
                  <option value="CE">C. extranjería</option>
                  <option value="PASAPORTE">Pasaporte</option>
                </select>
                <input className="campo" placeholder="Número" value={numDoc} onChange={(e) => setNumDoc(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="etiqueta">Dirección principal</label>
              <input className="campo" value={direccion} onChange={(e) => setDireccion(e.target.value)} />
            </div>
            <div>
              <label className="etiqueta">Fecha de nacimiento</label>
              <input type="date" className="campo sm:max-w-[220px]" value={nacimiento} onChange={(e) => setNacimiento(e.target.value)} />
              <p className="mt-1 text-xs text-tinta-suave">La usamos para sorprenderte en tu cumpleaños 🎂</p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={promos} onChange={(e) => setPromos(e.target.checked)} />
              Quiero recibir promociones por WhatsApp
            </label>

            {error && <p className="rounded-lg bg-rosa-50 px-3 py-2 text-sm text-rosa-600">{error}</p>}
            {ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">Datos guardados ✓</p>}

            <button onClick={guardar} disabled={guardando} className="btn-rosa w-full sm:w-auto">
              {guardando ? "Guardando…" : "Guardar cambios"}
            </button>
          </div>
        )}
      </div>

      {/* Accesos */}
      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        <Link href="/mis-pedidos" className="btn-contorno">Mis pedidos</Link>
        <Link href="/" className="btn-plano">Seguir comprando</Link>
        <BotonSalir />
      </div>
    </div>
  );
}
