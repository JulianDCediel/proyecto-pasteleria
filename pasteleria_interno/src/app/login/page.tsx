"use client";

import IconoSistema from "@/components/IconoSistema";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// useSearchParams exige un límite de Suspense para la prerenderización de Next.
export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <Formulario />
    </Suspense>
  );
}

function Formulario() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCargando(true);
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: email, password }),
      });
      const data = await r.json();
      if (!r.ok) {
        setError(data.error || "No se pudo iniciar sesión");
        setCargando(false);
        return;
      }
      const volver = params.get("volver");
      router.replace(volver && volver.startsWith("/") ? volver : data.destino);
    } catch {
      setError("No se pudo conectar. Revisa tu conexión.");
      setCargando(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-panel p-4">

      <div className="relative w-full max-w-sm aparecer">
        <div className="mb-8 text-center">
          <IconoSistema className="mx-auto mb-3 h-14 w-14" />
          <h1 className="text-2xl font-bold text-tinta">Panel administrativo</h1>
          <p className="mt-1 text-sm text-tinta-suave">Inicia sesión para continuar</p>
        </div>

        <form onSubmit={enviar} className="tarjeta space-y-4 p-6 shadow-suave">
          <div>
            <label className="etiqueta" htmlFor="email">Correo</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              className="campo"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div>
            <label className="etiqueta" htmlFor="password">Contraseña</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className="campo"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && (
            <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn-marca w-full" disabled={cargando}>
            {cargando ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-tinta-suave">
          ¿Olvidaste tu contraseña? Pídele a un administrador que la restablezca.
        </p>
      </div>
    </main>
  );
}
