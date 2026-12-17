// Etiquetas y colores de los estados, para mostrarlos consistentes en toda la pantalla.

export const ESTADO_PAGO: Record<string, { texto: string; clase: string }> = {
  PENDIENTE: { texto: "Pendiente de pago", clase: "bg-alerta/10 text-alerta" },
  PENDIENTE_PAGO_QR: { texto: "Esperando pago", clase: "bg-alerta/10 text-alerta" },
  ABONADO: { texto: "Abonado", clase: "bg-marca-50 text-marca-600" },
  PAGADO_TOTAL: { texto: "Pagado", clase: "bg-ok/10 text-ok" },
  ANULADO: { texto: "Anulado", clase: "bg-tinta/10 text-tinta-suave" },
};

export const ESTADO_PREP: Record<string, { texto: string; clase: string }> = {
  EN_ESPERA: { texto: "En espera", clase: "bg-tinta/10 text-tinta-suave" },
  EN_PREPARACION: { texto: "En preparación", clase: "bg-alerta/10 text-alerta" },
  LISTO: { texto: "Listo", clase: "bg-ok/10 text-ok" },
};

export const ESTADO_LOG: Record<string, { texto: string; clase: string }> = {
  PENDIENTE_RECOGIDA: { texto: "Por entregar", clase: "bg-alerta/10 text-alerta" },
  ENTREGADO: { texto: "Entregado", clase: "bg-ok/10 text-ok" },
};

export function Badge({ info }: { info?: { texto: string; clase: string } }) {
  if (!info) return null;
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${info.clase}`}>
      {info.texto}
    </span>
  );
}
