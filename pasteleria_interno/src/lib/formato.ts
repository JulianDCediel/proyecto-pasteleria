// Formato en pesos colombianos y fechas en hora de Colombia, consistente en todo el panel.

const pesos = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

export function cop(valor: number | null | undefined): string {
  return pesos.format(Number(valor || 0));
}

export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.endsWith("Z") || /[+-]\d\d:\d\d$/.test(iso) ? new Date(iso) : new Date(iso + "Z");
  return d.toLocaleString("es-CO", {
    timeZone: "America/Bogota",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function soloFecha(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(iso + "T12:00:00Z") : new Date(iso.endsWith("Z") ? iso : iso + "Z");
  return d.toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "2-digit", month: "long", year: "numeric" });
}
