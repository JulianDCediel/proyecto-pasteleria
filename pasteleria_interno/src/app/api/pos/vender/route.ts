import { NextRequest, NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

interface LineaVenta {
  presentacion_id: number;
  cantidad: number;
}
interface CuerpoVenta {
  cliente_id?: string | null; // vacío = consumidor final
  id_sucursal?: number | null;
  detalles: LineaVenta[];
  pago?: { monto: number; metodo_pago: string } | null;
  facturar_a?: Record<string, unknown> | null;
  requiere_factura?: boolean;
  notas?: string | null;
  fecha_entrega_programada?: string | null;
  venta_vitrina?: boolean;
}

// Crea una venta de mostrador. El precio y el nombre los pone el backend desde el catálogo.
export async function POST(req: NextRequest) {
  let c: CuerpoVenta;
  try {
    c = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!Array.isArray(c.detalles) || c.detalles.length === 0) {
    return NextResponse.json({ error: "Agrega al menos un producto" }, { status: 400 });
  }

  const body: Record<string, unknown> = {
    origen: "POS",
    detalles: c.detalles.map((d) => ({ presentacion_id: d.presentacion_id, cantidad: d.cantidad })),
    tipo_entrega: "RECOGER",
  };
  if (c.id_sucursal != null) body.id_sucursal = c.id_sucursal;
  if (c.pago) body.pago_inicial = c.pago;
  if (c.facturar_a) body.facturar_a = c.facturar_a;
  // Sin factura electrónica solo si el vendedor lo desmarca (por defecto se factura)
  body.requiere_factura = c.requiere_factura !== false;
  if (c.notas) body.notas = c.notas;
  // Encargo para otra fecha → va a cocina. "Para hoy" → sale de la vitrina, entregado al instante.
  if (c.fecha_entrega_programada) body.fecha_entrega_programada = c.fecha_entrega_programada;
  else body.venta_vitrina = c.venta_vitrina !== false;

  try {
    const pedido = await api("/ventas/pedidos", {
      method: "POST",
      body,
      query: { cliente_id: c.cliente_id || undefined },
    });
    return NextResponse.json({ pedido });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
