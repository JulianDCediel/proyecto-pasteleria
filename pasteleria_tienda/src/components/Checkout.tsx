"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { cop, soloFecha } from "@/lib/formato";
import { useCarrito } from "@/lib/carrito";
import type { Sucursal, ReglasPedidoWeb, Calendario } from "@/lib/tipos";

type Entrega = "RECOGER" | "DOMICILIO";

// Fecha ISO (YYYY-MM-DD) de un día, en zona local.
function iso(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function Checkout({ domicilio, notaDomicilio }: { domicilio: boolean; notaDomicilio?: string }) {
  const router = useRouter();
  const { items, total, vaciar } = useCarrito();

  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [sucursal, setSucursal] = useState<number | null>(null);
  const [reglas, setReglas] = useState<ReglasPedidoWeb | null>(null);
  const [calendario, setCalendario] = useState<Calendario | null>(null);
  const [fecha, setFecha] = useState("");
  const [entrega, setEntrega] = useState<Entrega>("RECOGER");
  const [direccion, setDireccion] = useState("");
  const [notas, setNotas] = useState("");
  // Factura electrónica: por defecto a nombre de "Consumidor final"; el cliente puede pedirla con sus datos
  const [quiereFactura, setQuiereFactura] = useState(true);
  const [aMiNombre, setAMiNombre] = useState(false);
  const [docTipo, setDocTipo] = useState("CC");
  const [docNumero, setDocNumero] = useState("");
  const [docNombre, setDocNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Cargar sucursales al montar.
  useEffect(() => {
    (async () => {
      const r = await fetch("/api/sucursales");
      const data = await r.json();
      if (r.ok) {
        setSucursales(data.sucursales || []);
        if ((data.sucursales || []).length === 1) setSucursal(data.sucursales[0].id);
      }
    })().catch(() => {});
  }, []);

  // Si el cliente tiene dirección principal en su cuenta, se deja escrita para el domicilio.
  useEffect(() => {
    (async () => {
      const r = await fetch("/api/mi-cuenta");
      if (!r.ok) return;
      const data = await r.json();
      const principal = data?.perfil?.direccion_envio_principal;
      if (principal) setDireccion((actual) => actual || principal);
    })().catch(() => {});
  }, []);

  // Al elegir sucursal: cargar reglas + calendario.
  const cargarCalendario = useCallback(async (sucId: number) => {
    setReglas(null);
    setCalendario(null);
    setFecha("");
    const r = await fetch(`/api/calendario/${sucId}`);
    const data = await r.json();
    if (r.ok) {
      setReglas(data.reglas);
      setCalendario(data.calendario);
    }
  }, []);

  useEffect(() => {
    if (sucursal != null) cargarCalendario(sucursal);
  }, [sucursal, cargarCalendario]);

  // ¿Es válido ese día? Debe estar en el rango, ser día de atención y no estar cerrado.
  function fechaValida(valor: string): string | null {
    if (!reglas || !calendario) return "Elige primero la sucursal.";
    if (valor < reglas.primera_fecha_disponible) {
      return `La primera fecha disponible es el ${soloFecha(reglas.primera_fecha_disponible)}.`;
    }
    if (valor > reglas.ultima_fecha_disponible) {
      return `La última fecha disponible es el ${soloFecha(reglas.ultima_fecha_disponible)}.`;
    }
    // getDay(): 0=domingo..6=sábado. El backend usa 0=lunes..6=domingo.
    const d = new Date(valor + "T12:00:00");
    const diaBackend = (d.getDay() + 6) % 7;
    if (!calendario.dias_atencion.includes(diaBackend)) {
      return "Ese día la sucursal no atiende. Elige otro.";
    }
    const cerrado = calendario.fechas_cerradas.find((f) => f.fecha === valor);
    if (cerrado) return `Ese día está cerrado (${cerrado.motivo}). Elige otro.`;
    return null;
  }

  const errorFecha = fecha ? fechaValida(fecha) : null;

  async function confirmar() {
    setError(null);
    if (items.length === 0) return setError("Tu carrito está vacío.");
    if (sucursal == null) return setError("Elige una sucursal.");
    if (!fecha) return setError("Elige el día de entrega.");
    const ef = fechaValida(fecha);
    if (ef) return setError(ef);
    if (entrega === "DOMICILIO" && !domicilio) return setError("Por ahora no hacemos entregas a domicilio.");
    if (entrega === "DOMICILIO" && direccion.trim().length < 5) {
      return setError("Indica la dirección de entrega.");
    }
    if (quiereFactura && aMiNombre && (docNumero.trim().length < 3 || docNombre.trim().length < 2)) {
      return setError("Completa el documento y el nombre para la factura.");
    }

    setEnviando(true);
    try {
      const r = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_sucursal: sucursal,
          detalles: items.map((i) => ({ presentacion_id: i.presentacionId, cantidad: i.cantidad })),
          tipo_entrega: entrega,
          direccion_entrega: entrega === "DOMICILIO" ? direccion.trim() : null,
          // Mediodía de la fecha elegida (hora de Colombia), para no cruzar día por zona horaria.
          fecha_entrega_programada: `${fecha}T12:00:00-05:00`,
          notas: notas.trim() || null,
          // Pago web = 100% del total. El backend genera el QR de pago.
          pago_inicial: { monto: total, metodo_pago: "TRANSFERENCIA" },
          requiere_factura: quiereFactura,
          facturar_a:
            quiereFactura && aMiNombre
              ? { tipo_documento: docTipo, numero_documento: docNumero.trim(), nombre: docNombre.trim() }
              : null,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo crear el pedido");
      vaciar();
      router.push(`/pedido/${data.pedido.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-tinta-suave">Tu carrito está vacío.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Finalizar pedido</h1>

      {/* Sucursal */}
      <div className="tarjeta mb-4 p-5">
        <p className="etiqueta">{entrega === "DOMICILIO" ? "¿Qué sucursal prepara tu pedido?" : "¿Dónde lo recoges?"}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {sucursales.map((s) => (
            <button
              key={s.id}
              onClick={() => setSucursal(s.id)}
              className={`rounded-xl border px-4 py-3 text-left transition ${
                sucursal === s.id ? "border-rosa bg-rosa-50" : "border-borde hover:border-rosa"
              }`}
            >
              <p className="font-semibold">{s.nombre}</p>
              <p className="text-xs text-tinta-suave">{s.ciudad || s.direccion || ""}</p>
            </button>
          ))}
          {sucursales.length === 0 && <p className="text-sm text-tinta-suave">Cargando sucursales…</p>}
        </div>
      </div>

      {/* Fecha de entrega */}
      <div className="tarjeta mb-4 p-5">
        <p className="etiqueta">¿Para qué día?</p>
        {sucursal == null ? (
          <p className="text-sm text-tinta-suave">Elige primero la sucursal.</p>
        ) : !reglas ? (
          <p className="text-sm text-tinta-suave">Cargando calendario…</p>
        ) : (
          <>
            <input
              type="date"
              className="campo"
              min={reglas.primera_fecha_disponible}
              max={reglas.ultima_fecha_disponible}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
            <p className="mt-2 text-xs text-tinta-suave">
              Los pedidos se preparan con mínimo {reglas.anticipacion_minima_dias} días de anticipación.
            </p>
            {errorFecha && <p className="mt-2 rounded-lg bg-rosa-50 px-3 py-2 text-sm text-rosa-600">{errorFecha}</p>}
          </>
        )}
      </div>

      {/* Entrega: la opción a domicilio solo aparece si el negocio la habilitó en el panel interno */}
      {domicilio ? (
      <div className="tarjeta mb-4 p-5">
        <p className="etiqueta">Entrega</p>
        <div className="mb-3 flex gap-2">
          <button
            onClick={() => setEntrega("RECOGER")}
            className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold ${entrega === "RECOGER" ? "border-rosa bg-rosa-50 text-rosa-600" : "border-borde"}`}
          >
            Recoger en tienda
          </button>
          <button
            onClick={() => setEntrega("DOMICILIO")}
            className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold ${entrega === "DOMICILIO" ? "border-rosa bg-rosa-50 text-rosa-600" : "border-borde"}`}
          >
            A domicilio
          </button>
        </div>
        {entrega === "DOMICILIO" && (
          <input className="campo" placeholder="Dirección de entrega" value={direccion} onChange={(e) => setDireccion(e.target.value)} />
        )}
        {entrega === "DOMICILIO" && notaDomicilio && <p className="mt-2 text-xs text-tinta-suave">{notaDomicilio}</p>}
      </div>
      ) : (
        <div className="tarjeta mb-4 flex items-center gap-3 p-5">
          <span className="text-2xl">🏬</span>
          <div>
            <p className="font-semibold">Recoges tu pedido en la sucursal</p>
            <p className="text-xs text-tinta-suave">Por ahora no tenemos entregas a domicilio.</p>
          </div>
        </div>
      )}

      {/* Notas */}
      <div className="tarjeta mb-4 p-5">
        <p className="etiqueta">Notas (opcional)</p>
        <textarea className="campo" rows={2} placeholder="Mensaje en la torta, alergias, preferencias…" value={notas} onChange={(e) => setNotas(e.target.value)} />
      </div>

      {/* Factura electrónica */}
      <div className="tarjeta mb-4 space-y-3 p-5">
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" checked={quiereFactura} onChange={(e) => setQuiereFactura(e.target.checked)} />
          Quiero factura electrónica
        </label>
        {quiereFactura && (
          <>
            <p className="text-xs text-tinta-suave">
              Te llega al correo cuando se confirme el pago. Sale a tu nombre si tienes tu documento en Mi cuenta; si no, a
              nombre de “Consumidor final”.
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={aMiNombre} onChange={(e) => setAMiNombre(e.target.checked)} />
              Con otros datos (por ejemplo, a nombre de mi empresa)
            </label>
            {aMiNombre && (
              <div className="space-y-2">
                <select className="campo" value={docTipo} onChange={(e) => setDocTipo(e.target.value)}>
                  <option value="CC">Cédula</option>
                  <option value="NIT">NIT</option>
                  <option value="CE">Cédula de extranjería</option>
                  <option value="PASAPORTE">Pasaporte</option>
                </select>
                <input className="campo" placeholder="Número de documento" value={docNumero} onChange={(e) => setDocNumero(e.target.value)} />
                <input
                  className="campo"
                  placeholder={docTipo === "NIT" ? "Razón social" : "Nombre completo"}
                  value={docNombre}
                  onChange={(e) => setDocNombre(e.target.value)}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Resumen y confirmar */}
      <div className="tarjeta p-5">
        <div className="flex items-center justify-between text-lg">
          <span className="font-semibold">Total a pagar</span>
          <span className="font-bold text-rosa">{cop(total)}</span>
        </div>
        {error && <p className="mt-3 rounded-lg bg-rosa-50 px-3 py-2 text-sm text-rosa-600">{error}</p>}
        <button onClick={confirmar} disabled={enviando} className="btn-rosa mt-4 w-full">
          {enviando ? "Creando pedido…" : "Confirmar y pagar"}
        </button>
      </div>
    </div>
  );
}
