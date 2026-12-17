"use client";

import { useEffect, useState } from "react";
import { cop } from "@/lib/formato";
import QrPago from "@/components/QrPago";

interface Props {
  pedido: any;
  onNueva: () => void;
}

// Pantalla posterior a la venta: resultado, factura y acceso a una nueva venta.
// Si se cobró por transferencia, la venta queda esperando el pago por QR. Con Wompi conectado se revisa sola cada
// 5 segundos; sin pasarela, el botón "Simular pago" hace de cuenta que llegó (solo pruebas).
export default function ComprobanteVenta({ pedido: inicial, onNueva }: Props) {
  const [pedido, setPedido] = useState<any>(inicial);
  const [simulando, setSimulando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const esperaPago = pedido?.estado_pago === "PENDIENTE_PAGO_QR";
  const facturada = pedido?.factura_estado === "EMITIDA";
  const errorFactura = pedido?.factura_estado === "ERROR";
  // Con pasarela real (Wompi) el pago se verifica; sin ella, se simula
  const conPasarela = Boolean(pedido?.wompi_transaccion_id) || String(pedido?.qr_pago_url || "").startsWith("data:");

  // Mientras espera el pago con Wompi, pregunta cada 5 segundos si ya llegó
  useEffect(() => {
    if (!esperaPago || !conPasarela) return;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/api/pedidos/${pedido.id}/simular-pago`, { method: "POST" });
        const data = await r.json();
        if (r.ok && data.pedido) setPedido(data.pedido);
      } catch {
        /* se reintenta en la siguiente vuelta */
      }
    }, 5000);
    return () => clearInterval(t);
  }, [esperaPago, conPasarela, pedido?.id]);

  async function simularPago() {
    setSimulando(true);
    setError(null);
    try {
      const r = await fetch(`/api/pedidos/${pedido.id}/simular-pago`, { method: "POST" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo confirmar el pago");
      setPedido(data.pedido);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSimulando(false);
    }
  }

  if (esperaPago) {
    return (
      <div className="flex h-screen items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="tarjeta p-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-alerta/10 text-3xl text-alerta">
              ⏳
            </div>
            <h2 className="text-xl font-bold">Esperando el pago</h2>
            <p className="mt-1 text-sm text-tinta-suave">Pedido #{pedido?.id} · Transferencia por QR</p>
            <p className="mt-4 text-3xl font-extrabold">{cop(pedido?.total_a_pagar)}</p>

            {pedido?.qr_pago_url ? (
              <div className="mt-4">
                <QrPago valor={pedido.qr_pago_url} />
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-panel p-3 text-sm text-tinta-suave">Generando el código QR… aparece en unos segundos.</p>
            )}

            <p className="mt-4 rounded-lg bg-panel p-3 text-sm text-tinta-suave">
              El cliente escanea el QR desde la app de su banco. Cuando el pago llegue, la venta queda pagada
              {pedido?.venta_vitrina ? ", se entrega" : ""} y se genera la factura automáticamente.
              {pedido?.venta_vitrina && " Mientras tanto las unidades quedan apartadas en la vitrina."}
            </p>

            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-error">{error}</p>}

            <div className="mt-5 space-y-2">
              <button onClick={simularPago} disabled={simulando} className="btn-marca w-full py-3 text-base">
                {simulando ? "Consultando…" : conPasarela ? "Verificar pago ahora" : "Simular pago"}
              </button>
              <p className="text-xs text-tinta-suave">
                {conPasarela
                  ? "El sistema revisa solo cada 5 segundos si el pago llegó."
                  : "Solo para pruebas: hace de cuenta que el pago llegó."}
              </p>
              <button onClick={onNueva} className="btn-plano w-full">
                Dejar pendiente y hacer otra venta
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="tarjeta p-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ok/10 text-3xl text-ok">
            ✓
          </div>
          <h2 className="text-xl font-bold">Venta registrada</h2>
          <p className="mt-1 text-sm text-tinta-suave">Pedido #{pedido?.id}</p>

          <p className="mt-4 text-3xl font-extrabold">{cop(pedido?.total_a_pagar)}</p>

          {Number(pedido?.saldo_pendiente) > 0 && (
            <div className="mt-3 rounded-lg bg-alerta/10 p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-tinta-suave">Abonado</span>
                <span className="font-semibold">{cop(pedido?.total_abonado)}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-tinta-suave">Saldo pendiente</span>
                <span className="font-bold text-alerta">{cop(pedido?.saldo_pendiente)}</span>
              </div>
              <p className="mt-2 text-xs text-tinta-suave">
                El saldo se cobra al entregar el pedido.
              </p>
            </div>
          )}

          <div className="mt-4 rounded-lg bg-panel p-3 text-sm">
            {facturada ? (
              <p className="font-semibold text-ok">Factura {pedido?.numero_factura_dian}</p>
            ) : errorFactura ? (
              <p className="font-semibold text-alerta">
                La factura quedó pendiente, el sistema la reintenta solo.
              </p>
            ) : Number(pedido?.saldo_pendiente) > 0 ? (
              <p className="text-tinta-suave">La factura se emite al pagar el saldo.</p>
            ) : (
              <p className="text-tinta-suave">Sin factura electrónica.</p>
            )}
          </div>

          <div className="mt-5 space-y-2">
            {facturada && (
              <a
                href={`/api/pos/factura/${pedido.id}`}
                target="_blank"
                rel="noopener"
                className="btn-plano w-full"
              >
                Ver / imprimir factura
              </a>
            )}
            <button onClick={onNueva} className="btn-marca w-full py-3 text-base">
              Nueva venta
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
