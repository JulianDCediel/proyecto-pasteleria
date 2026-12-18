"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// Mientras el pedido espera el pago, pregunta cada 5 segundos a Factus Pay si ya llegó.
// Cuando el pago entra (o el QR se renueva porque venció), recarga la página para mostrar el nuevo estado.
export default function EsperandoPago({ pedidoId, qrActual }: { pedidoId: number; qrActual?: string | null }) {
  const router = useRouter();
  const consultando = useRef(false);

  useEffect(() => {
    const t = setInterval(async () => {
      if (consultando.current || document.hidden) return;
      consultando.current = true;
      try {
        const r = await fetch(`/api/pedidos/${pedidoId}/verificar-pago`, { method: "POST" });
        if (!r.ok) return;
        const { pedido } = await r.json();
        const pagado = pedido?.estado_pago === "PAGADO_TOTAL" || pedido?.estado_pago === "ABONADO";
        if (pagado || (pedido?.qr_pago_url && pedido.qr_pago_url !== qrActual)) router.refresh();
      } catch {
        // Sin conexión por un momento: se vuelve a intentar en el siguiente ciclo
      } finally {
        consultando.current = false;
      }
    }, 5000);
    return () => clearInterval(t);
  }, [pedidoId, qrActual, router]);

  return (
    <p className="mt-3 flex items-center justify-center gap-2 border-t border-dashed border-rosa-200 pt-3 text-xs text-tinta-suave">
      <span className="h-2 w-2 animate-pulse rounded-full bg-rosa" />
      Esperando tu pago… la página se actualiza sola cuando se confirme.
    </p>
  );
}
