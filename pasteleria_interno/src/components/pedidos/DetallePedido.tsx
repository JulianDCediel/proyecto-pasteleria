"use client";

import { useCallback, useEffect, useState } from "react";
import { cop, fechaHora } from "@/lib/formato";
import type { Pedido } from "./tipos";
import { ESTADO_PAGO, ESTADO_PREP, ESTADO_LOG, Badge } from "./estados";
import QrPago from "@/components/QrPago";

// Transferencia incluye Nequi, Daviplata y bancos (QR de Factus Pay)
const METODOS = ["EFECTIVO", "TRANSFERENCIA"];

interface Props {
  pedidoId: number;
  puedeOperar: boolean;
  onCerrar: () => void;
  onCambio: () => void;
}

export default function DetallePedido({ pedidoId, puedeOperar, onCerrar, onCambio }: Props) {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accionando, setAccionando] = useState(false);
  const [metodo, setMetodo] = useState("EFECTIVO");
  const [abono, setAbono] = useState("");

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch(`/api/pedidos/${pedidoId}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo cargar el pedido");
      setPedido(data.pedido);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setCargando(false);
    }
  }, [pedidoId]);

  useEffect(() => {
    cargar();
    setAbono("");
  }, [cargar]);

  async function accion(fn: () => Promise<Response>, exito?: (p: Pedido) => void) {
    setAccionando(true);
    setError(null);
    try {
      const r = await fn();
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo completar la acción");
      setPedido(data.pedido);
      exito?.(data.pedido);
      onCambio();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setAccionando(false);
    }
  }

  const abonoNum = Number(abono.replace(/[^\d]/g, "")) || 0;

  function cobrarAbono() {
    if (abonoNum <= 0 || !pedido) return;
    if (abonoNum > pedido.saldo_pendiente) {
      setError(`El abono no puede superar el saldo pendiente (${cop(pedido.saldo_pendiente)}).`);
      return;
    }
    accion(
      () =>
        fetch(`/api/pedidos/${pedidoId}/abonar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ monto: abonoNum, metodo_pago: metodo }),
        }),
      () => setAbono("")
    );
  }

  const entregado = pedido?.estado_logistico === "ENTREGADO";
  const anulado = pedido?.anulado;
  const esperaPago = pedido?.estado_pago === "PENDIENTE" || pedido?.estado_pago === "PENDIENTE_PAGO_QR";
  // Un pedido web se paga en línea al 100%: su medio de pago es "Web" y no se puede cambiar.
  const esWeb = pedido?.origen === "ECOMMERCE";
  // Solo se entrega lo que cocina ya marcó como listo (el backend también lo exige).
  const listo = pedido?.estado_preparacion === "LISTO";
  // Abono o saldo solicitado por transferencia (Factus Pay) que todavía no llega
  const pagoPendiente = !esperaPago && Number(pedido?.pago_pendiente_monto || 0) > 0;
  const esTransferencia = metodo === "TRANSFERENCIA";
  const textoVerificar = "Verificar pago";
  const notaVerificar = "Se revisa solo cada 5 segundos; usa el botón si quieres consultar ya.";

  // Mientras espera un pago por Factus Pay, pregunta solo cada 5 segundos si ya llegó
  const esperandoPagoEnLinea = !anulado && (esperaPago || pagoPendiente) && !!pedido?.pasarela_referencia;
  useEffect(() => {
    if (!esperandoPagoEnLinea) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/pedidos/${pedidoId}/verificar-pago`, { method: "POST" });
        if (!r.ok) return;
        const data = await r.json();
        // Cambió el estado o llegó el abono pendiente
        if (data.pedido && (data.pedido.estado_pago !== pedido?.estado_pago || !data.pedido.pago_pendiente_monto)) {
          setPedido(data.pedido);
          onCambio();
        }
      } catch {
        // Se reintenta en el siguiente ciclo
      }
    }, 5000);
    return () => clearInterval(t);
  }, [esperandoPagoEnLinea, pedidoId, pedido?.estado_pago, onCambio]);

  function cancelarPendiente() {
    accion(() => fetch(`/api/pedidos/${pedidoId}/pago-pendiente/cancelar`, { method: "POST" }));
  }

  // Pregunta a Factus Pay si el pago pendiente ya llegó
  function verificarPago() {
    accion(() => fetch(`/api/pedidos/${pedidoId}/verificar-pago`, { method: "POST" }));
  }

  // Emite la factura de un pedido pagado que no la tiene (no la pidieron al comprar o quedó con error)
  function emitirFactura() {
    accion(() => fetch(`/api/pedidos/${pedidoId}/factura/emitir`, { method: "POST" }));
  }

  function entregar() {
    accion(() =>
      fetch(`/api/pedidos/${pedidoId}/entregar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metodo_pago_final: esWeb ? "TRANSFERENCIA" : metodo }),
      })
    );
  }

  return (
    <aside className="w-full border-t border-borde bg-white lg:w-[420px] lg:border-l lg:border-t-0">
      <div className="flex h-screen flex-col">
        <div className="flex items-center justify-between border-b border-borde p-4">
          <h2 className="text-lg font-bold">{pedido ? `Pedido #${pedido.id}` : "Pedido"}</h2>
          <button onClick={onCerrar} className="text-tinta-suave hover:text-marca" aria-label="Cerrar">✕</button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {cargando && <p className="text-sm text-tinta-suave">Cargando…</p>}
          {error && <div className="mb-3 rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</div>}

          {pedido && (
            <>
              <div className="mb-4 flex flex-wrap gap-1.5">
                <Badge info={ESTADO_PAGO[pedido.estado_pago]} />
                <Badge info={ESTADO_PREP[pedido.estado_preparacion]} />
                <Badge info={ESTADO_LOG[pedido.estado_logistico]} />
              </div>

              <div className="mb-4 space-y-1 text-sm text-tinta-suave">
                <p>
                  {pedido.origen === "ECOMMERCE"
                    ? "Pedido web"
                    : pedido.venta_vitrina && pedido.estado_logistico !== "ENTREGADO"
                    ? "Venta de mostrador (vitrina): unidades apartadas hasta que llegue el pago"
                    : pedido.venta_vitrina
                    ? "Venta de mostrador (vitrina, entregada al instante)"
                    : "Encargo de mostrador"}
                </p>
                {pedido.tipo_entrega === "DOMICILIO" ? (
                  <p>Domicilio: {pedido.direccion_entrega || "—"}</p>
                ) : (
                  <p>Para recoger en tienda</p>
                )}
                {pedido.fecha_entrega_programada && <p>Entrega: {fechaHora(pedido.fecha_entrega_programada)}</p>}
                {pedido.notas && <p className="text-tinta">Nota: {pedido.notas}</p>}
              </div>

              <ul className="mb-4 divide-y divide-borde rounded-lg border border-borde">
                {pedido.detalles.map((d) => (
                  <li key={d.id} className="flex justify-between gap-2 p-3 text-sm">
                    <span>
                      <span className="font-medium">{d.cantidad}×</span> {d.nombre_producto || `Producto ${d.presentacion_id}`}
                    </span>
                    <span className="whitespace-nowrap font-semibold">{cop(d.subtotal)}</span>
                  </li>
                ))}
              </ul>

              <div className="mb-4 space-y-1 rounded-lg bg-panel p-3 text-sm">
                <Fila etiqueta="Total" valor={cop(pedido.total_a_pagar)} fuerte />
                <Fila etiqueta="Abonado" valor={cop(pedido.total_abonado)} />
                {pedido.saldo_pendiente > 0 && (
                  <Fila etiqueta="Saldo pendiente" valor={cop(pedido.saldo_pendiente)} alerta />
                )}
              </div>

              {pedido.numero_factura_dian ? (
                <div className="mb-4">
                  <a
                    href={`/api/pos/factura/${pedido.id}`}
                    target="_blank"
                    rel="noopener"
                    className="btn-plano w-full"
                  >
                    Ver factura {pedido.numero_factura_dian}
                  </a>
                  {pedido.factura_correo_enviado && (
                    <p className="mt-1 text-center text-xs text-tinta-suave">Enviada al correo del cliente</p>
                  )}
                </div>
              ) : (
                !anulado &&
                pedido.estado_pago === "PAGADO_TOTAL" &&
                (pedido.factura_estado === "NO_SOLICITADA" || pedido.factura_estado === "ERROR") && (
                  <div className="mb-4 rounded-lg border border-borde p-3 text-sm">
                    <p className="mb-2 text-tinta-suave">
                      {pedido.factura_estado === "NO_SOLICITADA"
                        ? "El cliente no pidió factura electrónica."
                        : "La factura electrónica no se pudo emitir."}
                    </p>
                    {puedeOperar && (
                      <button onClick={emitirFactura} disabled={accionando} className="btn-plano w-full">
                        {pedido.factura_estado === "NO_SOLICITADA" ? "Emitir factura electrónica" : "Reintentar factura"}
                      </button>
                    )}
                  </div>
                )
              )}

              {pedido.pagos.length > 0 && (
                <div className="mb-2">
                  <p className="etiqueta">Pagos</p>
                  <ul className="space-y-1 text-sm">
                    {pedido.pagos.map((pg) => (
                      <li key={pg.id} className="flex justify-between text-tinta-suave">
                        <span>{esWeb ? "WEB" : pg.metodo_pago} · {fechaHora(pg.fecha_pago)}</span>
                        <span className="font-medium text-tinta">{cop(pg.monto)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        {/* Acciones */}
        {pedido && puedeOperar && !entregado && !anulado && (
          <div className="space-y-3 border-t border-borde p-4">
            {esperaPago ? (
              <>
                <p className="rounded-lg bg-alerta/10 px-3 py-2 text-sm text-alerta">
                  Este pedido espera el pago en línea (Factus Pay). Se confirma solo cuando llega el pago y en ese momento se genera la factura.
                </p>
                {pedido.estado_pago === "PENDIENTE_PAGO_QR" && (
                  <>
                    {pedido.qr_pago_url ? (
                      <QrPago valor={pedido.qr_pago_url} tamano={180} />
                    ) : (
                      <p className="text-center text-xs text-tinta-suave">Generando el código QR…</p>
                    )}
                    <button onClick={verificarPago} disabled={accionando} className="btn-marca w-full py-3">
                      {accionando ? "Consultando…" : textoVerificar}
                    </button>
                    <p className="text-center text-xs text-tinta-suave">{notaVerificar}</p>
                  </>
                )}
              </>
            ) : pagoPendiente ? (
              <>
                <div className="rounded-lg bg-alerta/10 px-3 py-2 text-sm text-alerta">
                  <p className="font-semibold">Transferencia pendiente: {cop(pedido.pago_pendiente_monto)}</p>
                  <p className="mt-1">
                    Se espera el pago por Factus Pay. Cuando llegue se registra
                    {Number(pedido.pago_pendiente_monto) >= pedido.saldo_pendiente ? " y se genera la factura" : " como abono"}.
                  </p>
                </div>
                {pedido.qr_pago_url ? (
                  <QrPago valor={pedido.qr_pago_url} tamano={180} />
                ) : (
                  <p className="text-center text-xs text-tinta-suave">Generando el código QR…</p>
                )}
                <button onClick={verificarPago} disabled={accionando} className="btn-marca w-full py-3">
                  {accionando ? "Consultando…" : textoVerificar}
                </button>
                <p className="text-center text-xs text-tinta-suave">{notaVerificar}</p>
                <button onClick={cancelarPendiente} disabled={accionando} className="btn-plano w-full text-sm">
                  Cancelar la transferencia (pagará de otra forma)
                </button>
              </>
            ) : (
              <>
                <div>
                  <span className="etiqueta">Método de pago</span>
                  {esWeb ? (
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg border border-marca bg-marca-50 px-2.5 py-1 text-xs font-semibold text-marca-600">
                        WEB
                      </span>
                      <span className="text-xs text-tinta-suave">Pagado en línea desde la tienda (automático).</span>
                    </div>
                  ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {METODOS.map((m) => (
                      <button
                        key={m}
                        onClick={() => setMetodo(m)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          metodo === m ? "border-marca bg-marca-50 text-marca-600" : "border-borde hover:border-marca"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  )}
                </div>

                {pedido.saldo_pendiente > 0 && (
                  <div>
                    <label className="etiqueta" htmlFor="abono-saldo">Abonar al saldo (opcional)</label>
                    <div className="flex gap-2">
                      <input
                        id="abono-saldo"
                        inputMode="numeric"
                        className="campo"
                        placeholder={cop(pedido.saldo_pendiente)}
                        value={abono}
                        onChange={(e) => setAbono(e.target.value)}
                      />
                      <button onClick={cobrarAbono} disabled={accionando || abonoNum <= 0} className="btn-plano whitespace-nowrap">
                        {esTransferencia ? "Solicitar" : "Abonar"}
                      </button>
                    </div>
                  </div>
                )}

                {esTransferencia && pedido.saldo_pendiente > 0 && (
                  <p className="rounded-lg bg-panel px-3 py-2 text-xs text-tinta-suave">
                    Con transferencia el pago queda <b>pendiente</b> hasta que llegue por Factus Pay; el pedido se entrega
                    cuando el saldo esté pagado.
                  </p>
                )}
                {!listo && (
                  <p className="rounded-lg bg-alerta/10 px-3 py-2 text-sm text-alerta">
                    👩‍🍳 Esperando que cocina marque este pedido como <b>listo</b>. Después podrás entregarlo.
                  </p>
                )}
                <button onClick={entregar} disabled={accionando || !listo} className="btn-marca w-full py-3">
                  {accionando
                    ? "Procesando…"
                    : pedido.saldo_pendiente > 0 && esTransferencia
                    ? `Solicitar transferencia del saldo ${cop(pedido.saldo_pendiente)}`
                    : pedido.saldo_pendiente > 0
                    ? `Cobrar saldo ${cop(pedido.saldo_pendiente)} y entregar`
                    : "Marcar entregado"}
                </button>
              </>
            )}
          </div>
        )}

        {pedido && entregado && (
          <div className="border-t border-borde p-4 text-center text-sm font-medium text-ok">
            Pedido entregado
          </div>
        )}
      </div>
    </aside>
  );
}

function Fila({ etiqueta, valor, fuerte, alerta }: { etiqueta: string; valor: string; fuerte?: boolean; alerta?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-tinta-suave">{etiqueta}</span>
      <span className={`${fuerte ? "font-bold" : "font-semibold"} ${alerta ? "text-alerta" : ""}`}>{valor}</span>
    </div>
  );
}
