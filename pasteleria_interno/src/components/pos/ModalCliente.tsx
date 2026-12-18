"use client";

import { useEffect, useRef, useState } from "react";
import type { Cliente } from "./tipos";

interface Props {
  onCerrar: () => void;
  onElegir: (c: Cliente) => void;
  onConsumidorFinal: () => void;
}

export default function ModalCliente({ onCerrar, onElegir, onConsumidorFinal }: Props) {
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<Cliente[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [modoNuevo, setModoNuevo] = useState(false);
  const [nuevo, setNuevo] = useState({ nombre: "", email: "", telefono: "", tipo_documento: "CC", numero_documento: "" });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (q.trim().length < 3) {
      setResultados([]);
      return;
    }
    setBuscando(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/pos/clientes?q=${encodeURIComponent(q.trim())}`);
        const data = await r.json();
        setResultados(r.ok ? data.clientes || [] : []);
      } catch {
        setResultados([]);
      } finally {
        setBuscando(false);
      }
    }, 350);
    return () => clearTimeout(timer.current);
  }, [q]);

  async function crear() {
    setError(null);
    if (!nuevo.nombre || !nuevo.email || !nuevo.telefono) {
      setError("Completa nombre, correo y teléfono.");
      return;
    }
    setGuardando(true);
    try {
      const r = await fetch("/api/pos/clientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...nuevo, numero_documento: nuevo.numero_documento.trim() || null }),
      });
      const data = await r.json();
      if (!r.ok) {
        setError(data.error || "No se pudo registrar el cliente");
        setGuardando(false);
        return;
      }
      onElegir(data.cliente);
    } catch {
      setError("No se pudo conectar con el servidor.");
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={onCerrar} />
      <div className="relative flex max-h-[90vh] w-full max-w-md flex-col rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-borde p-4">
          <h3 className="text-lg font-bold">{modoNuevo ? "Nuevo cliente" : "Buscar cliente"}</h3>
          <button onClick={onCerrar} className="text-tinta-suave hover:text-marca" aria-label="Cerrar">✕</button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {!modoNuevo ? (
            <>
              <input
                autoFocus
                className="campo"
                placeholder="Nombre, documento, teléfono o correo…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {buscando && <p className="text-sm text-tinta-suave">Buscando…</p>}
              {!buscando && q.trim().length >= 3 && resultados.length === 0 && (
                <p className="text-sm text-tinta-suave">Sin resultados. Puedes registrar uno nuevo.</p>
              )}
              <ul className="space-y-1">
                {resultados.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => onElegir(c)}
                      className="w-full rounded-lg border border-borde px-3 py-2 text-left hover:border-marca"
                    >
                      <p className="text-sm font-semibold">{c.nombre || c.email}</p>
                      <p className="text-xs text-tinta-suave">
                        {c.numero_documento ? `${c.tipo_documento || "CC"} ${c.numero_documento} · ` : ""}
                        {c.telefono || "sin teléfono"} · {c.email}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <input className="campo" placeholder="Nombre completo" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
              <input className="campo" placeholder="Teléfono" inputMode="tel" value={nuevo.telefono} onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })} />
              <input className="campo" placeholder="Correo" type="email" value={nuevo.email} onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })} />
              <div>
                <span className="etiqueta">Documento (opcional, para la factura electrónica)</span>
                <div className="grid grid-cols-[8rem_1fr] gap-2">
                  <select className="campo" value={nuevo.tipo_documento} onChange={(e) => setNuevo({ ...nuevo, tipo_documento: e.target.value })}>
                    <option value="CC">Cédula</option>
                    <option value="NIT">NIT</option>
                    <option value="CE">C. extranjería</option>
                    <option value="PASAPORTE">Pasaporte</option>
                  </select>
                  <input
                    className="campo"
                    placeholder={nuevo.tipo_documento === "NIT" ? "NIT sin dígito de verificación" : "Número"}
                    inputMode="numeric"
                    value={nuevo.numero_documento}
                    onChange={(e) => setNuevo({ ...nuevo, numero_documento: e.target.value })}
                  />
                </div>
              </div>
              {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
            </>
          )}
        </div>

        <div className="space-y-2 border-t border-borde p-4">
          {!modoNuevo ? (
            <>
              <button onClick={() => setModoNuevo(true)} className="btn-marca w-full">Registrar nuevo cliente</button>
              <button onClick={onConsumidorFinal} className="btn-plano w-full">Usar consumidor final</button>
            </>
          ) : (
            <>
              <button onClick={crear} disabled={guardando} className="btn-marca w-full">
                {guardando ? "Guardando…" : "Guardar y elegir"}
              </button>
              <button onClick={() => setModoNuevo(false)} className="btn-plano w-full">Volver a buscar</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
