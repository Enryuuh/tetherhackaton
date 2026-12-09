/** Millones de COP → texto corto */
export function fmtCOP(millones: number): string {
  if (!Number.isFinite(millones)) return '∞'
  if (millones >= 1000) return `$${(millones / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} mil M`
  return `$${Math.round(millones).toLocaleString('es-CO')} M`
}

export const fmt1 = (x: number) => x.toLocaleString('es-CO', { maximumFractionDigits: 1 })
export const fmt2 = (x: number) => x.toFixed(2)

/** Cuenta filas crudas de un archivo (para reporte de carga). */
export function contarFilas(texto: string, nombre: string): number {
  if (nombre.toLowerCase().endsWith('.csv')) {
    return Math.max(0, texto.split(/\r?\n/).filter((l) => l.trim()).length - 1)
  }
  try {
    const json = JSON.parse(texto)
    if (Array.isArray(json?.features)) return json.features.length
    if (Array.isArray(json)) return json.length
  } catch {
    /* ignore */
  }
  return 0
}
