/**
 * Estrellas de calificación (0 a 5) con relleno parcial: 4.5 muestra cuatro y media.
 * Las estrellas vacías van debajo y las llenas encima, recortadas al porcentaje del promedio.
 */
export default function Estrellas({ valor, tamano = "sm" }: { valor: number; tamano?: "xs" | "sm" | "lg" }) {
  const pct = Math.max(0, Math.min(5, valor)) * 20;
  const texto = tamano === "lg" ? "text-2xl" : tamano === "xs" ? "text-xs" : "text-sm";
  return (
    <span className={`relative inline-block leading-none tracking-tight ${texto}`} aria-label={`${valor.toFixed(1)} de 5 estrellas`}>
      <span className="text-borde">★★★★★</span>
      <span className="absolute inset-0 overflow-hidden whitespace-nowrap text-amber-400" style={{ width: `${pct}%` }}>★★★★★</span>
    </span>
  );
}
