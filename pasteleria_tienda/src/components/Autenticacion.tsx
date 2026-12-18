"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

type Modo = "entrar" | "registro";

export default function Autenticacion({ modoInicial }: { modoInicial: Modo }) {
  const params = useSearchParams();
  const volver = params.get("volver") || "/";

  const [modo, setModo] = useState<Modo>(modoInicial);
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [tipoDoc, setTipoDoc] = useState("CC");
  const [numDoc, setNumDoc] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setError(null);
    setAviso(null);
    if (!email.trim() || !password) return setError("Correo y contraseña son obligatorios.");
    if (modo === "registro" && password.length < 8) {
      return setError("La contraseña debe tener al menos 8 caracteres, con letras y números.");
    }
    setEnviando(true);
    try {
      const ruta = modo === "entrar" ? "/api/login" : "/api/registro";
      const cuerpo =
        modo === "entrar"
          ? { email: email.trim(), password }
          : {
              email: email.trim(),
              password,
              nombre: nombre.trim() || undefined,
              telefono: telefono.trim() || undefined,
              tipo_documento: numDoc.trim() ? tipoDoc : undefined,
              numero_documento: numDoc.trim() || undefined,
            };
      const r = await fetch(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo continuar");
      if (data.verificacion) {
        setAviso(data.mensaje || "Revisa tu correo para activar la cuenta.");
        setEnviando(false);
        return;
      }
      // Sesión iniciada: carga completa para que el encabezado lea la nueva cookie.
      window.location.assign(volver);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="tarjeta p-6">
        <div className="mb-5 flex gap-2">
          <button
            onClick={() => { setModo("entrar"); setError(null); setAviso(null); }}
            className={`flex-1 rounded-full py-2 text-sm font-semibold ${modo === "entrar" ? "bg-rosa text-white" : "bg-panel text-tinta-suave"}`}
          >
            Entrar
          </button>
          <button
            onClick={() => { setModo("registro"); setError(null); setAviso(null); }}
            className={`flex-1 rounded-full py-2 text-sm font-semibold ${modo === "registro" ? "bg-rosa text-white" : "bg-panel text-tinta-suave"}`}
          >
            Crear cuenta
          </button>
        </div>

        <div className="space-y-3">
          {modo === "registro" && (
            <div>
              <label className="etiqueta">Nombre</label>
              <input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </div>
          )}
          <div>
            <label className="etiqueta">Correo</label>
            <input className="campo" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {modo === "registro" && (
            <div>
              <label className="etiqueta">Teléfono (opcional)</label>
              <input className="campo" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
            </div>
          )}
          {modo === "registro" && (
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
          )}
          <div>
            <label className="etiqueta">Contraseña</label>
            <input className="campo" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && enviar()} />
            {modo === "registro" && <p className="mt-1 text-xs text-tinta-suave">Mínimo 8 caracteres, con letras y números.</p>}
          </div>

          {error && <p className="rounded-lg bg-rosa-50 px-3 py-2 text-sm text-rosa-600">{error}</p>}
          {aviso && <p className="rounded-lg bg-rosa-50 px-3 py-2 text-sm text-tinta">{aviso}</p>}

          <button onClick={enviar} disabled={enviando} className="btn-rosa w-full">
            {enviando ? "Un momento…" : modo === "entrar" ? "Entrar" : "Crear cuenta"}
          </button>

          {modo === "entrar" && (
            <p className="text-center text-sm">
              <Link href="/olvide-password" className="text-rosa-600 hover:underline">
                ¿Olvidaste tu contraseña?
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
