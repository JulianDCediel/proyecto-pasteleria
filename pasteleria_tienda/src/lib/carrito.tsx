"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ItemCarrito } from "./tipos";

const CLAVE = "pasteleria_carrito";

interface CarritoCtx {
  items: ItemCarrito[];
  total: number;
  unidades: number;
  agregar: (item: ItemCarrito) => void;
  cambiarCantidad: (presentacionId: number, cantidad: number) => void;
  quitar: (presentacionId: number) => void;
  vaciar: () => void;
}

const Ctx = createContext<CarritoCtx | null>(null);

export function ProveedorCarrito({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ItemCarrito[]>([]);
  const [listo, setListo] = useState(false);

  // Cargar del navegador al montar.
  useEffect(() => {
    try {
      const guardado = localStorage.getItem(CLAVE);
      if (guardado) setItems(JSON.parse(guardado));
    } catch {
      /* carrito vacío si el storage falla */
    }
    setListo(true);
  }, []);

  // Guardar al cambiar (una vez cargado, para no pisar con [] inicial).
  useEffect(() => {
    if (!listo) return;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(items));
    } catch {
      /* sin persistencia si el storage falla */
    }
  }, [items, listo]);

  function agregar(item: ItemCarrito) {
    setItems((prev) => {
      const i = prev.findIndex((x) => x.presentacionId === item.presentacionId);
      if (i >= 0) {
        const copia = [...prev];
        copia[i] = { ...copia[i], cantidad: copia[i].cantidad + item.cantidad };
        return copia;
      }
      return [...prev, item];
    });
  }

  function cambiarCantidad(presentacionId: number, cantidad: number) {
    setItems((prev) =>
      cantidad <= 0
        ? prev.filter((x) => x.presentacionId !== presentacionId)
        : prev.map((x) => (x.presentacionId === presentacionId ? { ...x, cantidad } : x)),
    );
  }

  function quitar(presentacionId: number) {
    setItems((prev) => prev.filter((x) => x.presentacionId !== presentacionId));
  }

  function vaciar() {
    setItems([]);
  }

  const total = useMemo(() => items.reduce((s, i) => s + i.precio * i.cantidad, 0), [items]);
  const unidades = useMemo(() => items.reduce((s, i) => s + i.cantidad, 0), [items]);

  return (
    <Ctx.Provider value={{ items, total, unidades, agregar, cambiarCantidad, quitar, vaciar }}>
      {children}
    </Ctx.Provider>
  );
}

export function useCarrito(): CarritoCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCarrito debe usarse dentro de ProveedorCarrito");
  return ctx;
}
