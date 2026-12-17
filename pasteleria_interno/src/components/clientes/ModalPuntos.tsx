"use client";

import { useState } from "react";

type Modo = "canjear" | "ajuste";

interface Props {
  clienteId: string;
  modo: Modo;
  disponibles: number; // puntos acumulados actuales (para avisar al canjear)
  onCerrar: () => void;
  onHecho: () => void;
}

// Modal doble: "canjear" descuenta puntos por un premio; "ajuste" corrige puntos (+/-) con motivo.
export default function ModalPuntos({ clienteId, modo, disponibles, onCerrar, onHecho }: Props) {
  const canjear = modo === "canjear";
  const [puntos, setPuntos] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setError(null);
    const n = Number(puntos);
    if (!Number.isFinite(n) || n === 0) {
      setError(canjear ? "Indica cuántos puntos canjea." : "Indica cuántos puntos ajustar (+ suma, − resta).");
      return;
    }
    if (canjear && n < 0) {
      setError("Al canjear, los puntos deben ser positivos.");
      return;
    }
    if (canjear && n > disponibles) {
      setError(`Solo tiene ${disponibles} puntos disponibles.`);
      return;
    }
    if (nota.trim().length < 3) {
      setError(canjear ? "Anota qué premio se entrega." : "Anota el motivo del ajuste.");
      return;
    }
    setEnviando(true);
    try {
      const ruta = canjear ? `/api/clientes/${clienteId}/canjear` : `/api/clientes/${clienteId}/ajuste`;
      const r = await fetch(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puntos: n, nota: nota.trim() }),
      });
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
        <h3 className="mb-1 text-lg font-bold">{canjear ? "Canjear puntos" : "Ajustar puntos"}</h3>
        <p className="mb-4 text-sm text-tinta-suave">
          {canjear
            ? `El cliente tiene ${disponibles} puntos disponibles.`
            : "Positivo suma, negativo resta. Queda registrado para auditoría."}
        </p>
        <div className="space-y-3">
          <div>
            <label className="etiqueta">{canjear ? "Puntos a canjear" : "Puntos a ajustar"}</label>
            <input
              className="campo text-lg"
              inputMode={canjear ? "numeric" : "text"}
              placeholder={canjear ? "100" : "+50 o -50"}
              value={puntos}
              onChange={(e) => setPuntos(e.target.value.replace(canjear ? /[^\d]/g : /[^\d-]/g, ""))}
            />
          </div>
          <div>
            <label className="etiqueta">{canjear ? "Premio entregado" : "Motivo"}</label>
            <input
              className="campo"
              placeholder={canjear ? "Torta porción de cortesía" : "Corrección por error de registro"}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </div>
          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>
        <div className="mt-5 flex gap-2">
          <button onClick={onCerrar} disabled={enviando} className="btn-plano flex-1">Cancelar</button>
          <button onClick={enviar} disabled={enviando} className="btn-marca flex-1">
            {enviando ? "Guardando…" : canjear ? "Canjear" : "Ajustar"}
          </button>
        </div>
      </div>
    </div>
  );
}
