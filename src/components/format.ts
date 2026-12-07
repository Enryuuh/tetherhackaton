/** Millones de COP → texto corto */
export function fmtCOP(millones: number): string {
  if (!Number.isFinite(millones)) return '∞'
  if (millones >= 1000) return `$${(millones / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} mil M`
  return `$${Math.round(millones).toLocaleString('es-CO')} M`
}

export const fmt1 = (x: number) => x.toLocaleString('es-CO', { maximumFractionDigits: 1 })
export const fmt2 = (x: number) => x.toFixed(2)
