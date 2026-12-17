"use client";

import { useMemo, useState } from "react";
import { cop } from "@/lib/formato";
import type { LineaTicket, Cliente, FacturarA } from "./tipos";

const METODOS = [
  { codigo: "EFECTIVO", etiqueta: "Efectivo" },
  { codigo: "TARJETA", etiqueta: "Tarjeta" },
  { codigo: "TRANSFERENCIA", etiqueta: "Transferencia" },
  { codigo: "NEQUI", etiqueta: "Nequi" },
  { codigo: "DAVIPLATA", etiqueta: "Daviplata" },
];

interface Props {
  total: number;
  lineas: LineaTicket[];
  cliente: Cliente;
  sucursalFija: number | null;
  vitrina: Record<number, number>;
  onCerrar: () => void;
  onVenta: (pedido: any) => void;
}

// Fecha-hora local (Colombia) en formato para <input type="datetime-local">.
function ahoraLocal(diasExtra = 0): string {
  const d = new Date(Date.now() + diasExtra * 86400000 - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

export default function ModalCobro({ total, lineas, cliente, sucursalFija, vitrina, onCerrar, onVenta }: Props) {
  const [metodo, setMetodo] = useState("EFECTIVO");
  // "total" cobra todo; "abono" cobra una parte y deja saldo pendiente (pedidos por encargo).
  const [tipoPago, setTipoPago] = useState<"total" | "abono">("total");
  const [abono, setAbono] = useState("");
  // Entrega: "hoy" = sale de la vitrina y se entrega ya (no pasa por cocina); "fecha" = encargo que va a cocina.
  // Si algo del ticket no alcanza en vitrina, se abre directamente como encargo.
  const faltantes = useMemo(
    () => lineas.filter((l) => l.cantidad > (vitrina[l.presentacionId] || 0)),
    [lineas, vitrina],
  );
  const [tipoEntrega, setTipoEntregaRaw] = useState<"hoy" | "fecha">(faltantes.length ? "fecha" : "hoy");
  const esHoy = tipoEntrega === "hoy";
  function setTipoEntrega(t: "hoy" | "fecha") {
    setTipoEntregaRaw(t);
    if (t === "hoy") {
      setTipoPago("total"); // venta de vitrina: siempre pago completo
    }
  }
  const [fechaEntrega, setFechaEntrega] = useState(ahoraLocal(3));
  const [notas, setNotas] = useState("");
  const [recibido, setRecibido] = useState("");
  const [facturarA, setFacturarA] = useState<FacturarA | null>(null);
  const [mostrarFactura, setMostrarFactura] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abonoNum = Number(abono.replace(/[^\d]/g, "")) || 0;
  // Monto que se cobra ahora: el total, o el abono (acotado al total).
  const aCobrar = tipoPago === "total" ? total : Math.min(abonoNum, total);
  const saldo = Math.max(total - aCobrar, 0);
  // Regla de negocio: el abono mínimo es la mitad del pedido (el backend también lo valida).
  const abonoMinimo = Math.round(total / 2);

  const recibidoNum = Number(recibido.replace(/[^\d]/g, "")) || 0;
  const vueltas = useMemo(() => (metodo === "EFECTIVO" ? recibidoNum - aCobrar : 0), [metodo, recibidoNum, aCobrar]);
  // Con efectivo se exige indicar con cuánto paga, y que alcance para lo que se cobra.
  const efectivoInsuficiente = metodo === "EFECTIVO" && recibidoNum < aCobrar;
  const abonoInvalido = tipoPago === "abono" && (aCobrar < abonoMinimo || aCobrar >= total);
  // No se puede cobrar: nada en el carrito, o monto a cobrar en cero/ inválido.
  const montoInvalido = aCobrar <= 0;

  async function cobrar() {
    setError(null);
    if (lineas.length === 0 || montoInvalido) {
      setError("No hay un monto válido para cobrar.");
      return;
    }
    if (tipoPago === "abono" && abonoInvalido) {
      setError(`El abono debe ser al menos la mitad (${cop(abonoMinimo)}) y menor al total (${cop(total)}).`);
      return;
    }
    if (metodo === "EFECTIVO") {
      if (recibidoNum === 0) {
        setError("Indica con cuánto paga el cliente.");
        return;
      }
      if (recibidoNum < aCobrar) {
        setError(`El efectivo recibido (${cop(recibidoNum)}) no alcanza para cobrar ${cop(aCobrar)}.`);
        return;
      }
    }
    if (mostrarFactura && (!facturarA?.numero_documento || !facturarA?.nombre)) {
      setError("Completa el documento y el nombre para la factura.");
      return;
    }
    if (esHoy && faltantes.length > 0) {
      setError("No hay suficientes unidades en vitrina. Véndelo como encargo o quita esos productos.");
      return;
    }
    if (tipoEntrega === "fecha") {
      if (!fechaEntrega) {
        setError("Elige la fecha de entrega del encargo.");
        return;
      }
      if (new Date(fechaEntrega).getTime() < Date.now() - 60000) {
        setError("La fecha de entrega no puede ser en el pasado.");
        return;
      }
    }
    setEnviando(true);
    try {
      const r = await fetch("/api/pos/vender", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cliente_id: cliente.id || null, // sin cliente = consumidor final
          id_sucursal: sucursalFija,
          detalles: lineas.map((l) => ({ presentacion_id: l.presentacionId, cantidad: l.cantidad })),
          pago: { monto: aCobrar, metodo_pago: metodo },
          facturar_a: mostrarFactura ? facturarA : null,
          // Encargo: se envía la fecha (sin zona; el backend la interpreta en hora de Colombia).
          fecha_entrega_programada: tipoEntrega === "fecha" ? fechaEntrega : null,
          venta_vitrina: esHoy,
          notas: notas.trim() || null,
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        setError(data.error || "No se pudo registrar la venta");
        setEnviando(false);
        return;
      }
      onVenta(data.pedido);
    } catch {
      setError("No se pudo conectar con el servidor.");
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={enviando ? undefined : onCerrar} />
      <div className="relative flex max-h-[90vh] w-full max-w-md flex-col rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-borde p-4">
          <h3 className="text-lg font-bold">Cobrar</h3>
          <button onClick={onCerrar} className="text-tinta-suave hover:text-marca" aria-label="Cerrar">✕</button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {!cliente.id && (
            <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">
              Venta a consumidor final: la factura sale a nombre de “Consumidor final”. Si el cliente quiere la factura con sus datos, marca la opción de abajo o elige un cliente.
            </p>
          )}

          {/* Entrega: hoy o encargo para otra fecha */}
          <div>
            <span className="etiqueta">¿Para cuándo?</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setTipoEntrega("hoy")}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  tipoEntrega === "hoy" ? "border-marca bg-marca-50 text-marca-600" : "border-borde hover:border-marca"
                }`}
              >
                Para hoy (vitrina)
              </button>
              <button
                onClick={() => setTipoEntrega("fecha")}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  tipoEntrega === "fecha" ? "border-marca bg-marca-50 text-marca-600" : "border-borde hover:border-marca"
                }`}
              >
                Encargo (otra fecha)
              </button>
            </div>
            {esHoy &&
              (faltantes.length > 0 ? (
                <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-error">
                  <p className="font-semibold">No alcanza en vitrina:</p>
                  <ul className="mt-1 list-disc pl-4">
                    {faltantes.map((l) => (
                      <li key={l.presentacionId}>
                        {l.productoNombre} · {l.presentacionNombre}: pides {l.cantidad}, hay {vitrina[l.presentacionId] || 0}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1">Cámbialo a encargo o ajusta el ticket. No se pueden mezclar en una misma venta.</p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-tinta-suave">
                  Sale de la vitrina y queda entregado al instante (no pasa por cocina). Se cobra completo.
                </p>
              ))}
            {tipoEntrega === "fecha" && (
              <p className="mt-2 text-xs text-tinta-suave">Se crea un pedido que va a cocina para prepararlo.</p>
            )}
            {tipoEntrega === "fecha" && (
              <input
                type="datetime-local"
                className="campo mt-2"
                min={ahoraLocal()}
                value={fechaEntrega}
                onChange={(e) => setFechaEntrega(e.target.value)}
              />
            )}
          </div>

          {/* Nota para la cocina */}
          <div>
            <label className="etiqueta" htmlFor="notas">Nota (opcional)</label>
            <input
              id="notas"
              className="campo"
              placeholder="Ej: sin nueces, mensaje en la torta…"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
            />
          </div>

          {/* Pago total o abono (el abono solo aplica a encargos) */}
          <div hidden={esHoy}>
            <span className="etiqueta">¿Cómo paga?</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setTipoPago("total")}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  tipoPago === "total" ? "border-marca bg-marca-50 text-marca-600" : "border-borde hover:border-marca"
                }`}
              >
                Pago total
              </button>
              <button
                onClick={() => setTipoPago("abono")}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  tipoPago === "abono" ? "border-marca bg-marca-50 text-marca-600" : "border-borde hover:border-marca"
                }`}
              >
                Abono
              </button>
            </div>
          </div>

          {tipoPago === "abono" && (
            <div>
              <label className="etiqueta" htmlFor="abono">¿Cuánto abona?</label>
              <input
                id="abono"
                inputMode="numeric"
                className="campo text-lg"
                placeholder={cop(abonoMinimo)}
                value={abono}
                onChange={(e) => setAbono(e.target.value.replace(/[^\d]/g, ""))}
              />
              <div className="mt-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setAbono(String(abonoMinimo))}
                  className="rounded-md border border-borde px-2 py-1 text-xs text-tinta-suave hover:border-marca"
                >
                  Mitad ({cop(abonoMinimo)})
                </button>
                <span className="text-xs text-tinta-suave">Mínimo: {cop(abonoMinimo)}</span>
              </div>
              {abonoNum > 0 && abonoNum < abonoMinimo && (
                <p className="mt-1 text-xs font-semibold text-marca-600">
                  El abono mínimo es la mitad del pedido.
                </p>
              )}
            </div>
          )}

          {/* Resumen del cobro */}
          <div className="rounded-lg bg-panel p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-tinta-suave">Total del pedido</span>
              <span className="font-semibold">{cop(total)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-tinta-suave">Se cobra ahora</span>
              <span className="font-bold text-marca">{cop(aCobrar)}</span>
            </div>
            {tipoPago === "abono" && (
              <div className="mt-1 flex justify-between">
                <span className="text-tinta-suave">Saldo pendiente</span>
                <span className="font-semibold text-alerta">{cop(saldo)}</span>
              </div>
            )}
          </div>

          <div>
            <span className="etiqueta">Método de pago</span>
            <div className="grid grid-cols-2 gap-2">
              {METODOS.map((m) => (
                <button
                  key={m.codigo}
                  onClick={() => setMetodo(m.codigo)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    metodo === m.codigo ? "border-marca bg-marca-50 text-marca-600" : "border-borde hover:border-marca"
                  }`}
                >
                  {m.etiqueta}
                </button>
              ))}
            </div>
          </div>

          {metodo === "TRANSFERENCIA" && (
            <p className="rounded-lg bg-alerta/10 px-3 py-2 text-sm text-alerta">
              La venta queda <b>pendiente de pago</b> hasta que llegue la transferencia por Factus Pay; ahí se marca como
              pagada{esHoy ? ", se entrega" : ""} y se genera la factura.
              {esHoy && " Mientras tanto las unidades quedan apartadas en la vitrina."}
            </p>
          )}

          {metodo === "EFECTIVO" && (
            <div>
              <label className="etiqueta" htmlFor="recibido">¿Con cuánto paga?</label>
              <input
                id="recibido"
                inputMode="numeric"
                className="campo text-lg"
                placeholder={cop(aCobrar)}
                value={recibido}
                onChange={(e) => setRecibido(e.target.value.replace(/[^\d]/g, ""))}
              />
              {recibidoNum === 0 ? (
                <p className="mt-2 text-sm text-tinta-suave">Indica con cuánto paga para calcular las vueltas.</p>
              ) : efectivoInsuficiente ? (
                <p className="mt-2 text-sm font-semibold text-marca-600">Faltan {cop(aCobrar - recibidoNum)}</p>
              ) : (
                <p className="mt-2 text-sm font-semibold text-ok">Vueltas: {cop(vueltas)}</p>
              )}
            </div>
          )}

          <div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={mostrarFactura}
                onChange={(e) => {
                  setMostrarFactura(e.target.checked);
                  setFacturarA(e.target.checked ? { tipo_documento: "CC", numero_documento: "", nombre: "" } : null);
                }}
              />
              Factura a nombre de un cliente
            </label>
            {mostrarFactura && facturarA && (
              <div className="mt-3 space-y-2 rounded-lg border border-borde p-3">
                {tipoPago === "abono" && (
                  <p className="text-xs text-tinta-suave">
                    La factura se emite cuando el pedido quede pagado por completo, al cobrar el saldo.
                  </p>
                )}
                <select
                  className="campo"
                  value={facturarA.tipo_documento}
                  onChange={(e) => setFacturarA({ ...facturarA, tipo_documento: e.target.value as FacturarA["tipo_documento"] })}
                >
                  <option value="CC">Cédula</option>
                  <option value="NIT">NIT</option>
                  <option value="CE">Cédula extranjería</option>
                  <option value="PASAPORTE">Pasaporte</option>
                </select>
                <input
                  className="campo"
                  placeholder="Número de documento"
                  value={facturarA.numero_documento}
                  onChange={(e) => setFacturarA({ ...facturarA, numero_documento: e.target.value })}
                />
                <input
                  className="campo"
                  placeholder={facturarA.tipo_documento === "NIT" ? "Razón social" : "Nombre completo"}
                  value={facturarA.nombre}
                  onChange={(e) => setFacturarA({ ...facturarA, nombre: e.target.value })}
                />
              </div>
            )}
          </div>

          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>

        <div className="border-t border-borde p-4">
          <button
            onClick={cobrar}
            disabled={enviando || efectivoInsuficiente || abonoInvalido || montoInvalido || (esHoy && faltantes.length > 0)}
            className="btn-marca w-full py-3 text-base"
          >
            {enviando ? "Procesando…" : `Confirmar ${tipoPago === "abono" ? "abono" : "cobro"} ${cop(aCobrar)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
