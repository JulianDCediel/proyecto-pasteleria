import { NextRequest, NextResponse } from "next/server";
import { responder, type MensajeChat } from "@/lib/asistente";

// Chat del asistente de la tienda. Se limita el tamaño de la conversación y los mensajes por minuto
// por IP para que nadie gaste la cuota de Gemini.
const MAX_MENSAJES = 12;
const MAX_CARACTERES = 800;
const LIMITE_POR_MINUTO = 15;
const uso = new Map<string, number[]>();

function excedeLimite(ip: string): boolean {
  const ahora = Date.now();
  const recientes = (uso.get(ip) || []).filter((t) => ahora - t < 60_000);
  recientes.push(ahora);
  uso.set(ip, recientes);
  if (uso.size > 5000) uso.clear();
  return recientes.length > LIMITE_POR_MINUTO;
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.ip || "local";
  if (excedeLimite(ip)) {
    return NextResponse.json({ error: "Estás escribiendo muy rápido. Espera un momento y vuelve a intentarlo." }, { status: 429 });
  }
  let mensajes: MensajeChat[];
  try {
    const body = await req.json();
    mensajes = (Array.isArray(body?.mensajes) ? body.mensajes : [])
      .filter((m: MensajeChat) => (m?.rol === "usuario" || m?.rol === "asistente") && typeof m.texto === "string" && m.texto.trim())
      .slice(-MAX_MENSAJES)
      .map((m: MensajeChat) => ({ rol: m.rol, texto: m.texto.slice(0, MAX_CARACTERES) }));
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!mensajes.length || mensajes[mensajes.length - 1].rol !== "usuario") {
    return NextResponse.json({ error: "Escribe un mensaje" }, { status: 400 });
  }
  // Gemini exige que la conversación empiece con el usuario
  while (mensajes.length && mensajes[0].rol !== "usuario") mensajes.shift();

  try {
    const respuesta = await responder(mensajes);
    return NextResponse.json({ respuesta });
  } catch (e) {
    console.error("Asistente:", e);
    return NextResponse.json(
      { error: "El asistente no está disponible en este momento. Inténtalo más tarde." },
      { status: 503 },
    );
  }
}
