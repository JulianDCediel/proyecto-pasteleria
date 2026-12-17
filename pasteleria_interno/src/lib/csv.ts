// Utilidades para exportar datos a CSV (compatibles con Excel y Power BI).

function escapar(valor: unknown): string {
  const s = valor === null || valor === undefined ? "" : String(valor);
  // Entre comillas si tiene coma, comillas o salto de línea; las comillas se duplican.
  if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Descarga un CSV a partir de filas (objetos). `columnas` define el orden y el encabezado.
 * Usa ';' como separador (lo prefiere Excel en configuración regional ES) y BOM para que
 * las tildes se vean bien al abrirlo.
 */
export function descargarCSV(
  nombreArchivo: string,
  columnas: { clave: string; titulo: string }[],
  filas: Record<string, unknown>[] | readonly object[],
) {
  const sep = ";";
  const encabezado = columnas.map((c) => escapar(c.titulo)).join(sep);
  const cuerpo = filas
    .map((f) => columnas.map((c) => escapar((f as Record<string, unknown>)[c.clave])).join(sep))
    .join("\n");
  const contenido = "\uFEFF" + encabezado + "\n" + cuerpo; // BOM UTF-8

  const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreArchivo.endsWith(".csv") ? nombreArchivo : `${nombreArchivo}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
