import { redirect } from "next/navigation";
import QrPago from "@/components/QrPago";
import Link from "next/link";
import { leerSesion } from "@/lib/sesion";
import { api } from "@/lib/gateway";
import { cop, soloFecha } from "@/lib/formato";
import BotonSimularPago from "@/components/BotonSimularPago";

interface Detalle { id: number; nombre_producto?: string | null; cantidad: number; subtotal: number }
interface Pedido {
  id: number;
  total_a_pagar: number;
  total_abonado: number;
  saldo_pendiente: number;
  estado_pago: string;
  tipo_entrega?: string | null;
  direccion_entrega?: string | null;
  fecha_entrega_programada?: string | null;
  qr_pago_url?: string | null;
  detalles: Detalle[];
}

const ESTADO_PAGO: Record<string, string> = {
  PENDIENTE: "Pendiente de pago",
  PENDIENTE_PAGO_QR: "Esperando tu pago",
  ABONADO: "Abonado",
  PAGADO_TOTAL: "Pagado",
};

export default async function PedidoPage({ params }: { params: { id: string } }) {
  const sesion = leerSesion();
  if (!sesion) redirect(`/login?volver=/pedido/${params.id}`);

  let pedido: Pedido;
  try {
    pedido = await api<Pedido>(`/ventas/pedidos/${params.id}`);
  } catch {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-tinta-suave">No encontramos ese pedido.</p>
        <Link href="/mis-pedidos" className="btn-contorno mt-4 inline-flex">Ver mis pedidos</Link>
      </div>
    );
  }

  const pagado = pedido.estado_pago === "PAGADO_TOTAL" || pedido.estado_pago === "ABONADO";

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <div className="tarjeta p-6 text-center">
        <p className="text-5xl">{pagado ? "🎉" : "🧾"}</p>
        <h1 className="mt-3 text-2xl font-bold">Pedido #{pedido.id}</h1>
        <p className="mt-1 text-tinta-suave">{ESTADO_PAGO[pedido.estado_pago] || pedido.estado_pago}</p>

        {!pagado && (
          <div className="mt-6 rounded-xl border border-rosa-200 bg-rosa-50 p-4">
            <p className="text-sm font-medium text-tinta">
              Para confirmar tu pedido, paga {cop(pedido.total_a_pagar)} escaneando este código:
            </p>
            {pedido.qr_pago_url && (
              <div className="mt-3">
                <QrPago valor={pedido.qr_pago_url} />
              </div>
            )}
            <BotonSimularPago pedidoId={pedido.id} conPasarela={String(pedido.qr_pago_url || "").startsWith("data:")} />
          </div>
        )}
      </div>

      <div className="tarjeta mt-4 p-5">
        <p className="etiqueta">Resumen</p>
        <ul className="space-y-1 text-sm">
          {pedido.detalles.map((d) => (
            <li key={d.id} className="flex justify-between">
              <span>{d.cantidad} × {d.nombre_producto}</span>
              <span className="font-medium">{cop(d.subtotal)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-between border-t border-borde pt-3 font-bold">
          <span>Total</span>
          <span className="text-rosa">{cop(pedido.total_a_pagar)}</span>
        </div>
        {pedido.fecha_entrega_programada && (
          <p className="mt-3 text-sm text-tinta-suave">
            Entrega: {soloFecha(pedido.fecha_entrega_programada)} ·{" "}
            {pedido.tipo_entrega === "DOMICILIO" ? `Domicilio (${pedido.direccion_entrega})` : "Recoger en tienda"}
          </p>
        )}
      </div>

      <div className="mt-6 flex justify-center gap-3">
        <Link href="/mis-pedidos" className="btn-contorno">Mis pedidos</Link>
        <Link href="/" className="btn-plano">Seguir comprando</Link>
      </div>
    </div>
  );
}
