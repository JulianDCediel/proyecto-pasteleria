"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

export default function Resetear() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function guardar() {
    setError(null);
    if (password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres, con letras y números.");
    if (password !== confirmar) return setError("Las contraseñas no coinciden.");
    setEnviando(true);
    try {
      const r = await fetch("/api/resetear-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password_nueva: password }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cambiar la contraseña");
      setListo(true);
      setTimeout(() => router.push("/login"), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="tarjeta p-6 text-center">
          <h1 className="text-xl font-bold">Enlace inválido</h1>
          <p className="mt-2 text-sm text-tinta-suave">
            Este enlace no es válido o ya se usó. Solicita uno nuevo desde “¿Olvidaste tu contraseña?”.
          </p>
          <Link href="/olvide-password" className="btn-rosa mt-4 inline-flex">Pedir un enlace nuevo</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="tarjeta p-6">
        <h1 className="text-xl font-bold">Nueva contraseña</h1>

        {listo ? (
          <div className="mt-4 space-y-3">
            <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
              ¡Listo! Tu contraseña se cambió. Te llevamos a iniciar sesión…
            </p>
            <Link href="/login" className="btn-contorno w-full">Ir a entrar</Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div>
              <label className="etiqueta">Nueva contraseña</label>
              <input className="campo" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <p className="mt-1 text-xs text-tinta-suave">Mínimo 8 caracteres, con letras y números.</p>
            </div>
            <div>
              <label className="etiqueta">Repite la contraseña</label>
              <input className="campo" type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && guardar()} />
            </div>
            {error && <p className="rounded-lg bg-rosa-50 px-3 py-2 text-sm text-rosa-600">{error}</p>}
            <button onClick={guardar} disabled={enviando} className="btn-rosa w-full">
              {enviando ? "Guardando…" : "Cambiar contraseña"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
