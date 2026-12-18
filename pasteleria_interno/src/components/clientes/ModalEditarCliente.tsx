"use client";

import { useState } from "react";

export interface DatosCliente {
  nombre: string | null;
  telefono: string | null;
  tipo_documento?: string | null;
  numero_documento?: string | null;
  direccion_envio_principal: string | null;
  ciudad: string | null;
  fecha_nacimiento: string | null;
  recibir_promociones_whatsapp: boolean;
}

interface Props {
  clienteId: string;
  datos: DatosCliente;
  onCerrar: () => void;
  onHecho: () => void;
}

// Deja solo los 10 dígitos del celular (quita +57, espacios o guiones de datos viejos).
function soloCelular(telefono: string | null): string {
  const d = (telefono || "").replace(/[^\d]/g, "");
  return d.length === 12 && d.startsWith("57") ? d.slice(2) : d.slice(0, 10);
}

// Edición de la ficha del cliente. Nombre y teléfono también se actualizan en su cuenta,
// que es de donde salen los avisos de WhatsApp.
export default function ModalEditarCliente({ clienteId, datos, onCerrar, onHecho }: Props) {
  const [form, setForm] = useState({
    nombre: datos.nombre || "",
    telefono: soloCelular(datos.telefono),
    tipo_documento: datos.tipo_documento || "CC",
    numero_documento: datos.numero_documento || "",
    direccion_envio_principal: datos.direccion_envio_principal || "",
    ciudad: datos.ciudad || "",
    fecha_nacimiento: datos.fecha_nacimiento || "",
    recibir_promociones_whatsapp: datos.recibir_promociones_whatsapp,
  });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function cambiar<K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  async function guardar() {
    setError(null);
    const telefono = form.telefono.replace(/[^\d]/g, "");
    if (telefono && telefono.length !== 10) {
      setError("El teléfono debe tener 10 dígitos (celular de Colombia).");
      return;
    }
    // El documento solo se envía si lo cambiaron, para no borrar uno registrado desde el POS
    const { tipo_documento, numero_documento, ...resto } = form;
    const cuerpo: Record<string, unknown> = { ...resto, nombre: form.nombre.trim(), telefono };
    const docCambio =
      numero_documento.trim() !== (datos.numero_documento || "") ||
      (numero_documento.trim() !== "" && tipo_documento !== (datos.tipo_documento || "CC"));
    if (docCambio) {
      cuerpo.tipo_documento = tipo_documento;
      cuerpo.numero_documento = numero_documento.trim();
    }
    setEnviando(true);
    try {
      const r = await fetch(`/api/clientes/${clienteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo guardar");
      onHecho();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/50" onClick={enviando ? undefined : onCerrar} />
      <div className="relative w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold">Editar cliente</h3>
        <div className="space-y-3">
          <div>
            <label className="etiqueta">Nombre</label>
            <input className="campo" value={form.nombre} onChange={(e) => cambiar("nombre", e.target.value)} />
          </div>
          <div>
            <label className="etiqueta">Teléfono (WhatsApp)</label>
            <input
              className="campo"
              inputMode="numeric"
              placeholder="3001234567"
              value={form.telefono}
              onChange={(e) => cambiar("telefono", e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
            />
          </div>
          <div>
            <label className="etiqueta">Documento (para la factura electrónica)</label>
            <div className="grid grid-cols-[8rem_1fr] gap-2">
              <select className="campo" value={form.tipo_documento} onChange={(e) => cambiar("tipo_documento", e.target.value)}>
                <option value="CC">Cédula</option>
                <option value="NIT">NIT</option>
                <option value="CE">C. extranjería</option>
                <option value="PASAPORTE">Pasaporte</option>
              </select>
              <input
                className="campo"
                placeholder="Sin documento: factura a consumidor final"
                value={form.numero_documento}
                onChange={(e) => cambiar("numero_documento", e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="etiqueta">Ciudad</label>
              <input className="campo" value={form.ciudad} onChange={(e) => cambiar("ciudad", e.target.value)} />
            </div>
            <div>
              <label className="etiqueta">Cumpleaños</label>
              <input
                type="date"
                className="campo"
                value={form.fecha_nacimiento}
                onChange={(e) => cambiar("fecha_nacimiento", e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="etiqueta">Dirección principal</label>
            <input
              className="campo"
              value={form.direccion_envio_principal}
              onChange={(e) => cambiar("direccion_envio_principal", e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.recibir_promociones_whatsapp}
              onChange={(e) => cambiar("recibir_promociones_whatsapp", e.target.checked)}
            />
            Acepta recibir promociones por WhatsApp
          </label>
          {error && <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-600">{error}</p>}
        </div>
        <div className="mt-5 flex gap-2">
          <button onClick={onCerrar} disabled={enviando} className="btn-plano flex-1">Cancelar</button>
          <button onClick={guardar} disabled={enviando} className="btn-marca flex-1">
            {enviando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
