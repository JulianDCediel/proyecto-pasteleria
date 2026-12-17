"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Con Wompi conectado: "Ya pagué" consulta a la pasarela si el pago llegó. Sin pasarela: simula el pago (pruebas).
export default function BotonSimularPago({ pedidoId, conPasarela = false }: { pedidoId: number; conPasarela?: boolean }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pagar() {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch(`/api/pedidos/${pedidoId}/simular-pago`, { method: "POST" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo verificar el pago");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setCargando(false);
    }
  }

  return (
    <div className="mt-3 border-t border-dashed border-rosa-200 pt-3">
      <button
        onClick={pagar}
        disabled={cargando}
        className="w-full rounded-full border border-dashed border-rosa-200 bg-white px-4 py-2 text-xs font-semibold text-rosa-600 hover:bg-rosa-50"
      >
        {cargando ? "Consultando…" : conPasarela ? "Ya pagué, verificar" : "🧪 Simular pago (solo pruebas)"}
      </button>
      {error && <p className="mt-2 text-xs text-rosa-600">{error}</p>}
    </div>
  );
}
