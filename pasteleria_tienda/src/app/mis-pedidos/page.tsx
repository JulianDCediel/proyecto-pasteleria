import { redirect } from "next/navigation";
import Link from "next/link";
import { leerSesion } from "@/lib/sesion";
import { api } from "@/lib/gateway";
import { cop, soloFecha } from "@/lib/formato";

interface Pedido {
  id: number;
  total_a_pagar: number;
  estado_pago: string;
  estado_preparacion: string;
  fecha_entrega_programada?: string | null;
  fecha_creacion: string;
}

const ESTADO_PAGO: Record<string, string> = {
  PENDIENTE: "Pendiente de pago",
  PENDIENTE_PAGO_QR: "Esperando pago",
  ABONADO: "Abonado",
  PAGADO_TOTAL: "Pagado",
};

const COLOR_PAGO: Record<string, string> = {
  PAGADO_TOTAL: "bg-green-100 text-green-700",
  ABONADO: "bg-amber-100 text-amber-800",
  PENDIENTE: "bg-rosa-50 text-rosa-600",
  PENDIENTE_PAGO_QR: "bg-rosa-50 text-rosa-600",
};

export default async function MisPedidosPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login?volver=/mis-pedidos");

  let items: Pedido[] = [];
  try {
    const data = await api<{ items: Pedido[] }>("/ventas/mis-pedidos", { query: { limit: 50 } });
    items = data.items || [];
  } catch {
    items = [];
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Mis pedidos</h1>

      {items.length === 0 ? (
        <div className="tarjeta p-10 text-center">
          <p className="text-tinta-suave">Todavía no tienes pedidos.</p>
          <Link href="/" className="btn-rosa mt-4 inline-flex">Ver el catálogo</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((p) => (
            <Link key={p.id} href={`/pedido/${p.id}`} className="tarjeta flex items-center justify-between p-4 transition hover:shadow-suave">
              <div>
                <p className="font-semibold">Pedido #{p.id}</p>
                <p className="text-xs text-tinta-suave">
                  {p.fecha_entrega_programada ? `Entrega ${soloFecha(p.fecha_entrega_programada)}` : `Creado ${soloFecha(p.fecha_creacion)}`}
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold text-rosa">{cop(p.total_a_pagar)}</p>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_PAGO[p.estado_pago] || "bg-panel text-tinta-suave"}`}>
                  {ESTADO_PAGO[p.estado_pago] || p.estado_pago}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
