"use client";

import { useState } from "react";
import Link from "next/link";

export default function OlvidePasswordPage() {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setError(null);
    if (!email.trim()) return setError("Indica tu correo.");
    setEnviando(true);
    try {
      const r = await fetch("/api/recuperar-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo enviar el enlace");
      setEnviado(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="tarjeta p-6">
        <h1 className="text-xl font-bold">Recuperar contraseña</h1>

        {enviado ? (
          <div className="mt-4 space-y-3">
            <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
              Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña. Revisa tu bandeja (y el spam).
            </p>
            <Link href="/login" className="btn-contorno w-full">Volver a entrar</Link>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-tinta-suave">
              Escribe tu correo y te enviaremos un enlace para crear una nueva contraseña.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="etiqueta">Correo</label>
                <input
                  className="campo"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && enviar()}
                />
              </div>
              {error && <p className="rounded-lg bg-rosa-50 px-3 py-2 text-sm text-rosa-600">{error}</p>}
              <button onClick={enviar} disabled={enviando} className="btn-rosa w-full">
                {enviando ? "Enviando…" : "Enviar enlace"}
              </button>
              <p className="text-center text-sm">
                <Link href="/login" className="text-tinta-suave hover:text-rosa">Volver a entrar</Link>
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
