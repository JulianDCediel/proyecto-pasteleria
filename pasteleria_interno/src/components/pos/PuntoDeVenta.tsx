"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Producto, LineaTicket, Cliente } from "./tipos";
import Catalogo from "./Catalogo";
import Ticket from "./Ticket";
import ModalCobro from "./ModalCobro";
import ModalCliente from "./ModalCliente";
import ComprobanteVenta from "./ComprobanteVenta";
import { usePublicarPantalla, abrirPantallaCliente, type EstadoPantalla } from "@/lib/pantallaCliente";

type ResumenCobro = { aCobrar: number; metodo: string; recibido: number; vueltas: number; saldo: number };

const CONSUMIDOR_FINAL: Cliente = { id: "", nombre: "Consumidor final", email: "" };

interface Sucursal {
  id: number;
  nombre: string;
  ciudad?: string | null;
}

export default function PuntoDeVenta({
  sucursalFija,
  debeElegirSucursal,
}: {
  sucursalFija: number | null;
  debeElegirSucursal: boolean;
}) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  // Sucursal en la que se registra la venta. El vendedor la tiene fija; el admin la elige.
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [sucursalElegida, setSucursalElegida] = useState<number | null>(sucursalFija);

  const [lineas, setLineas] = useState<LineaTicket[]>([]);
  const [cliente, setCliente] = useState<Cliente>(CONSUMIDOR_FINAL);

  const [cobroAbierto, setCobroAbierto] = useState(false);
  const [clienteAbierto, setClienteAbierto] = useState(false);
  const [ventaHecha, setVentaHecha] = useState<any | null>(null);
  // Para la pantalla del cliente: lo que se está cobrando y el pedido ya registrado (se actualiza cuando llega el pago)
  const [resumenCobro, setResumenCobro] = useState<ResumenCobro | null>(null);
  const [pedidoActual, setPedidoActual] = useState<any | null>(null);
  // Unidades en vitrina por presentación (productos ya hechos para vender "para hoy").
  const [vitrina, setVitrina] = useState<Record<number, number>>({});

  const cargarVitrina = useCallback(async (sucursal: number | null) => {
    if (sucursal == null) return setVitrina({});
    try {
      const r = await fetch(`/api/vitrina?sucursal_id=${sucursal}`);
      const data = await r.json();
      if (!r.ok) return;
      const mapa: Record<number, number> = {};
      for (const f of data.vitrina as { presentacion_id: number; cantidad: number }[]) mapa[f.presentacion_id] = f.cantidad;
      setVitrina(mapa);
    } catch {
      /* sin datos de vitrina: el backend igual valida al cobrar */
    }
  }, []);

  useEffect(() => {
    cargarVitrina(sucursalElegida);
  }, [sucursalElegida, cargarVitrina]);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/pos/catalogo");
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "No se pudo cargar el catálogo");
        setProductos(data.productos);
        setCategorias(data.categorias);
      } catch (e) {
        setErrorCarga(e instanceof Error ? e.message : "Error al cargar");
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!debeElegirSucursal) return;
    (async () => {
      try {
        const r = await fetch("/api/pos/sucursales");
        const data = await r.json();
        if (r.ok) {
          setSucursales(data.sucursales || []);
          if ((data.sucursales || []).length === 1) setSucursalElegida(data.sucursales[0].id);
        }
      } catch {
        /* el selector queda vacío; el usuario verá el aviso de elegir sucursal */
      }
    })();
  }, [debeElegirSucursal]);

  const total = useMemo(() => lineas.reduce((s, l) => s + l.precio * l.cantidad, 0), [lineas]);
  const unidades = useMemo(() => lineas.reduce((s, l) => s + l.cantidad, 0), [lineas]);

  // Lo que ve el cliente en el segundo monitor. Se calcula del estado de la caja y se publica cada vez que cambia.
  const estadoPantalla = useMemo<EstadoPantalla>(() => {
    const p = pedidoActual || ventaHecha;
    const nombreCliente = cliente.id ? cliente.nombre || null : null;
    if (p) {
      if (p.estado_pago === "PENDIENTE_PAGO_QR") {
        return { fase: "esperando_pago", pedidoId: p.id, monto: Number(p.pago_pendiente_monto || p.total_a_pagar), qr: p.qr_pago_url || null };
      }
      return { fase: "pagado", pedidoId: p.id, total: Number(p.total_a_pagar), abonado: Number(p.total_abonado), saldo: Number(p.saldo_pendiente), cliente: nombreCliente };
    }
    if (lineas.length === 0) return { fase: "inactiva" };
    const base = {
      lineas: lineas.map((l) => ({
        nombre: l.productoNombre,
        presentacion: l.presentacionNombre,
        cantidad: l.cantidad,
        precio: l.precio,
        imagen: productos.find((p) => p.presentaciones.some((x) => x.id === l.presentacionId))?.imagen || null,
      })),
      total,
      unidades,
      cliente: nombreCliente,
    };
    return cobroAbierto && resumenCobro ? { fase: "cobro", ...base, cobro: resumenCobro } : { fase: "venta", ...base };
  }, [pedidoActual, ventaHecha, lineas, productos, total, unidades, cliente, cobroAbierto, resumenCobro]);
  usePublicarPantalla(estadoPantalla);

  function agregar(l: LineaTicket) {
    setLineas((prev) => {
      const i = prev.findIndex((x) => x.presentacionId === l.presentacionId);
      if (i >= 0) {
        const copia = [...prev];
        copia[i] = { ...copia[i], cantidad: copia[i].cantidad + l.cantidad };
        return copia;
      }
      return [...prev, l];
    });
  }
  function cambiarCantidad(presentacionId: number, cantidad: number) {
    setLineas((prev) =>
      cantidad <= 0
        ? prev.filter((l) => l.presentacionId !== presentacionId)
        : prev.map((l) => (l.presentacionId === presentacionId ? { ...l, cantidad } : l))
    );
  }
  function vaciar() {
    setLineas([]);
    setCliente(CONSUMIDOR_FINAL);
  }

  if (ventaHecha) {
    return (
      <ComprobanteVenta
        pedido={ventaHecha}
        onActualizar={setPedidoActual}
        onNueva={() => {
          setVentaHecha(null);
          setPedidoActual(null);
          vaciar();
          cargarVitrina(sucursalElegida); // la venta pudo bajar unidades de vitrina
        }}
      />
    );
  }

  return (
    <div className="flex h-screen flex-col lg:flex-row">
      <section className="flex-1 overflow-y-auto p-4">
        {cargando && <p className="text-sm text-tinta-suave">Cargando catálogo…</p>}
        {errorCarga && (
          <div className="tarjeta p-4 text-sm text-marca-600">
            {errorCarga}. Verifica que el catálogo tenga productos y que el servidor esté activo.
          </div>
        )}
        {!cargando && !errorCarga && (
          <Catalogo productos={productos} categorias={categorias} vitrina={vitrina} onAgregar={agregar} />
        )}
      </section>

      <aside className="w-full border-t border-borde bg-white lg:w-[380px] lg:border-l lg:border-t-0">
        <Ticket
          lineas={lineas}
          cliente={cliente}
          total={total}
          unidades={unidades}
          mostrarSelectorSucursal={debeElegirSucursal}
          sucursales={sucursales}
          sucursalElegida={sucursalElegida}
          onElegirSucursal={setSucursalElegida}
          onCambiarCantidad={cambiarCantidad}
          onVaciar={vaciar}
          onCobrar={() => setCobroAbierto(true)}
          onCambiarCliente={() => setClienteAbierto(true)}
          onAbrirPantalla={abrirPantallaCliente}
        />
      </aside>

      {cobroAbierto && (
        <ModalCobro
          total={total}
          lineas={lineas}
          cliente={cliente}
          sucursalFija={sucursalElegida}
          vitrina={vitrina}
          onResumen={setResumenCobro}
          onCerrar={() => {
            setCobroAbierto(false);
            setResumenCobro(null);
          }}
          onVenta={(pedido) => {
            setCobroAbierto(false);
            setResumenCobro(null);
            setVentaHecha(pedido);
          }}
        />
      )}

      {clienteAbierto && (
        <ModalCliente
          onCerrar={() => setClienteAbierto(false)}
          onElegir={(c) => {
            setCliente(c);
            setClienteAbierto(false);
          }}
          onConsumidorFinal={() => {
            setCliente(CONSUMIDOR_FINAL);
            setClienteAbierto(false);
          }}
        />
      )}
    </div>
  );
}
