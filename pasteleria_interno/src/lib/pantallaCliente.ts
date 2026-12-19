"use client";

import { useEffect, useRef } from "react";

/**
 * Pantalla del cliente del POS (segundo monitor mirando al cliente).
 * La caja y la pantalla son dos ventanas del mismo navegador y se hablan con BroadcastChannel:
 * no pasa por el servidor, funciona sin internet y se actualiza al instante.
 * La caja publica una "foto" completa del estado cada vez que cambia; la pantalla solo la dibuja.
 */
export const CANAL_PANTALLA = "pos-pantalla-cliente";

export interface LineaPantalla {
  nombre: string;
  presentacion: string;
  cantidad: number;
  precio: number;
  imagen?: string | null;
}

export type EstadoPantalla =
  | { fase: "inactiva" }
  | { fase: "venta"; lineas: LineaPantalla[]; total: number; unidades: number; cliente: string | null }
  | {
      fase: "cobro";
      lineas: LineaPantalla[];
      total: number;
      unidades: number;
      cliente: string | null;
      cobro: { aCobrar: number; metodo: string; recibido: number; vueltas: number; saldo: number };
    }
  | { fase: "esperando_pago"; pedidoId: number; monto: number; qr: string | null }
  | { fase: "pagado"; pedidoId: number; total: number; abonado: number; saldo: number; cliente: string | null };

type Mensaje = { tipo: "estado"; estado: EstadoPantalla } | { tipo: "pedir_estado" };

/** Lo usa la caja: publica el estado y responde cuando una pantalla recién abierta lo pide. */
export function usePublicarPantalla(estado: EstadoPantalla) {
  const canal = useRef<BroadcastChannel | null>(null);
  const ultimo = useRef(estado);
  ultimo.current = estado;

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(CANAL_PANTALLA);
    canal.current = c;
    c.onmessage = (e: MessageEvent<Mensaje>) => {
      if (e.data?.tipo === "pedir_estado") c.postMessage({ tipo: "estado", estado: ultimo.current } satisfies Mensaje);
    };
    return () => {
      // Al salir del POS la pantalla vuelve a la bienvenida
      c.postMessage({ tipo: "estado", estado: { fase: "inactiva" } } satisfies Mensaje);
      c.close();
      canal.current = null;
    };
  }, []);

  const clave = JSON.stringify(estado);
  useEffect(() => {
    canal.current?.postMessage({ tipo: "estado", estado: ultimo.current } satisfies Mensaje);
  }, [clave]);
}

/** Lo usa la pantalla del cliente: escucha a la caja y le pide el estado al abrirse. */
export function useEscucharPantalla(alRecibir: (estado: EstadoPantalla) => void) {
  const cb = useRef(alRecibir);
  cb.current = alRecibir;
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(CANAL_PANTALLA);
    c.onmessage = (e: MessageEvent<Mensaje>) => {
      if (e.data?.tipo === "estado") cb.current(e.data.estado);
    };
    c.postMessage({ tipo: "pedir_estado" } satisfies Mensaje);
    return () => c.close();
  }, []);
}

/** Abre (o trae al frente) la ventana de la pantalla del cliente. */
export function abrirPantallaCliente() {
  const w = window.open("/pantalla-cliente", "pantalla-cliente", "popup=yes,width=1280,height=800");
  w?.focus();
}
