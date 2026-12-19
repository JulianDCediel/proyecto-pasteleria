"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";

interface Mensaje {
  rol: "usuario" | "asistente";
  texto: string;
}

const SUGERENCIAS = ["¿Cómo va mi pedido?", "¿Qué tortas tienen?", "Sedes y horarios", "¿Cómo puedo pagar?", "¿Cuántos puntos tengo?"];

/** Convierte **negrita**, [enlaces](/ruta) y saltos de línea. Solo se aceptan enlaces internos. */
function TextoConFormato({ texto }: { texto: string }) {
  return (
    <>
      {texto.split("\n").map((linea, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {linea.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g).map((trozo, j) => {
            const enlace = trozo.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
            if (enlace) {
              const ruta = enlace[2];
              return ruta.startsWith("/") && !ruta.startsWith("//") ? (
                <Link key={j} href={ruta} className="font-semibold text-rosa underline underline-offset-2">
                  {enlace[1]}
                </Link>
              ) : (
                <span key={j}>{enlace[1]}</span>
              );
            }
            const negrita = trozo.match(/^\*\*([^*]+)\*\*$/);
            if (negrita) return <strong key={j}>{negrita[1]}</strong>;
            return <Fragment key={j}>{trozo}</Fragment>;
          })}
        </Fragment>
      ))}
    </>
  );
}

export default function Asistente({ nombreTienda }: { nombreTienda: string }) {
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes, cargando, abierto]);

  async function enviar(contenido: string) {
    const limpio = contenido.trim();
    if (!limpio || cargando) return;
    const nuevos: Mensaje[] = [...mensajes, { rol: "usuario", texto: limpio }];
    setMensajes(nuevos);
    setTexto("");
    setCargando(true);
    try {
      const r = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensajes: nuevos }),
      });
      const data = await r.json().catch(() => ({}));
      setMensajes([...nuevos, { rol: "asistente", texto: data.respuesta || data.error || "No pude responder, intenta de nuevo." }]);
    } catch {
      setMensajes([...nuevos, { rol: "asistente", texto: "No me pude conectar. Revisa tu internet e intenta de nuevo." }]);
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3">
      {abierto && (
        <div className="flex h-[min(560px,calc(100vh-7rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-borde bg-white shadow-xl">
          <div className="flex items-center justify-between bg-rosa px-4 py-3 text-white">
            <div>
              <p className="text-sm font-bold">Asistente de {nombreTienda}</p>
              <p className="text-xs opacity-90">Pedidos, productos, pagos y más</p>
            </div>
            <button onClick={() => setAbierto(false)} aria-label="Cerrar chat" className="rounded-full p-1 text-xl leading-none hover:bg-white/20">
              ×
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-crema/40 p-3 text-sm">
            <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-tinta shadow-sm">
              ¡Hola! Soy el asistente de {nombreTienda}. Te puedo contar cómo va tu pedido, qué productos y precios tenemos,
              dónde están las sedes y cómo pagar. ¿En qué te ayudo?
            </div>
            {mensajes.map((m, i) => (
              <div key={i} className={m.rol === "usuario" ? "flex justify-end" : "flex"}>
                <div
                  className={
                    m.rol === "usuario"
                      ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-rosa px-3 py-2 text-white"
                      : "max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-tinta shadow-sm"
                  }
                >
                  {m.rol === "asistente" ? <TextoConFormato texto={m.texto} /> : m.texto}
                </div>
              </div>
            ))}
            {cargando && (
              <div className="flex">
                <div className="rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-tinta-suave shadow-sm">Escribiendo…</div>
              </div>
            )}
            {!mensajes.length && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGERENCIAS.map((s) => (
                  <button
                    key={s}
                    onClick={() => enviar(s)}
                    className="rounded-full border border-rosa-200 bg-white px-3 py-1 text-xs font-medium text-rosa-600 hover:border-rosa"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <div ref={fin} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              enviar(texto);
            }}
            className="flex gap-2 border-t border-borde p-3"
          >
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={800}
              placeholder="Escribe tu pregunta…"
              aria-label="Mensaje para el asistente"
              className="flex-1 rounded-full border border-borde px-4 py-2 text-sm outline-none focus:border-rosa"
            />
            <button type="submit" disabled={cargando || !texto.trim()} className="btn-rosa px-4 py-2 text-sm disabled:opacity-50">
              Enviar
            </button>
          </form>
        </div>
      )}

      <button
        onClick={() => setAbierto((a) => !a)}
        aria-label={abierto ? "Cerrar asistente" : "Abrir asistente"}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-rosa text-2xl text-white shadow-xl transition hover:scale-105 hover:bg-rosa-600"
      >
        {abierto ? "×" : "💬"}
      </button>
    </div>
  );
}
