"use client";

import { cop } from "@/lib/formato";

const PRIMARIO = "#2563EB";
const SECUNDARIO = "#93C5FD";

// --------------------------------------------- Columnas (ventas por día)
export function GraficoColumnas({ datos }: { datos: { etiqueta: string; valor: number }[] }) {
  if (datos.length === 0) return <p className="text-sm text-tinta-suave">Sin datos.</p>;
  const max = Math.max(...datos.map((d) => d.valor), 1);
  const ancho = Math.max(datos.length * 44, 320);
  const alto = 200;
  const base = alto - 24; // deja espacio para etiquetas abajo
  const anchoCol = ancho / datos.length;

  return (
    <div className="overflow-x-auto">
      <svg width={ancho} height={alto} role="img" aria-label="Ventas por día">
        {datos.map((d, i) => {
          const h = (d.valor / max) * (base - 10);
          const x = i * anchoCol + anchoCol * 0.2;
          const w = anchoCol * 0.6;
          const y = base - h;
          return (
            <g key={i}>
              <rect x={x} y={y} width={w} height={h} rx={4} fill={PRIMARIO}>
                <title>{`${d.etiqueta}: ${cop(d.valor)}`}</title>
              </rect>
              <text x={x + w / 2} y={base + 14} textAnchor="middle" fontSize="9" fill="#6B7280">
                {d.etiqueta}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// --------------------------------------------- Barras horizontales (top productos)
export function BarrasHorizontales({ datos }: { datos: { etiqueta: string; valor: number; detalle?: string }[] }) {
  if (datos.length === 0) return <p className="text-sm text-tinta-suave">Sin datos.</p>;
  const max = Math.max(...datos.map((d) => d.valor), 1);
  return (
    <div className="space-y-2">
      {datos.map((d, i) => (
        <div key={i} className="text-sm">
          <div className="mb-0.5 flex justify-between">
            <span className="truncate pr-2 font-medium">{d.etiqueta}</span>
            <span className="shrink-0 text-tinta-suave">{d.detalle ?? d.valor}</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-crema">
            <div className="h-full rounded-full bg-marca" style={{ width: `${(d.valor / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// --------------------------------------------- Dona (distribución por canal)
export function GraficoDona({ datos }: { datos: { etiqueta: string; valor: number }[] }) {
  const total = datos.reduce((s, d) => s + d.valor, 0);
  if (total === 0) return <p className="text-sm text-tinta-suave">Sin datos.</p>;

  const colores = [PRIMARIO, SECUNDARIO, "#0F766E", "#F59E0B", "#6B7280"];
  const R = 70;
  const grosor = 26;
  const C = 2 * Math.PI * R;
  let acumulado = 0;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg width={170} height={170} viewBox="0 0 170 170" role="img" aria-label="Distribución por canal">
        <g transform="translate(85,85) rotate(-90)">
          {datos.map((d, i) => {
            const frac = d.valor / total;
            const dash = frac * C;
            const seg = (
              <circle
                key={i}
                r={R}
                fill="none"
                stroke={colores[i % colores.length]}
                strokeWidth={grosor}
                strokeDasharray={`${dash} ${C - dash}`}
                strokeDashoffset={-acumulado}
              >
                <title>{`${d.etiqueta}: ${cop(d.valor)} (${Math.round(frac * 100)}%)`}</title>
              </circle>
            );
            acumulado += dash;
            return seg;
          })}
        </g>
      </svg>
      <ul className="space-y-1.5 text-sm">
        {datos.map((d, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: colores[i % colores.length] }} />
            <span className="font-medium">{d.etiqueta}</span>
            <span className="text-tinta-suave">· {cop(d.valor)} ({Math.round((d.valor / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
