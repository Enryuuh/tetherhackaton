/**
 * Reportes ciudadanos (prototipo de demostración).
 * Se guardan SOLO en el navegador (localStorage): no hay servidor ni datos personales.
 * No cambian el puntaje de riesgo; marcan la zona para inspección.
 */
export type TipoReporte = 'arroyo' | 'inundacion' | 'grieta' | 'deslizamiento' | 'humo' | 'vivienda'

export const TIPO_REPORTE_LABEL: Record<TipoReporte, string> = {
  arroyo: 'Arroyo creciendo',
  inundacion: 'Calle inundada',
  grieta: 'Grieta en terreno o muro',
  deslizamiento: 'Deslizamiento',
  humo: 'Humo o fuego en lote',
  vivienda: 'Vivienda en peligro',
}

export interface Reporte {
  id: string
  lon: number
  lat: number
  barrio: string
  tipo: TipoReporte
  texto: string
  /** ISO 8601 */
  fecha: string
}

const CLAVE = 'bp-reportes-v1'

export function cargarReportes(): Reporte[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]')
    return Array.isArray(v) ? v.filter((r) => r && typeof r.lon === 'number' && typeof r.lat === 'number' && r.tipo in TIPO_REPORTE_LABEL) : []
  } catch {
    return []
  }
}

export function guardarReportes(rs: Reporte[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(rs))
  } catch {
    /* almacenamiento no disponible: los reportes viven solo en memoria */
  }
}

/** Barrio del punto más cercano (aproximación sin polígonos). */
export function barrioCercano(lon: number, lat: number, puntos: { lon: number; lat: number; barrio: string }[]): string {
  let mejor = ''
  let dMin = Infinity
  const cos = Math.cos((lat * Math.PI) / 180)
  for (const p of puntos) {
    const d = ((p.lon - lon) * cos) ** 2 + (p.lat - lat) ** 2
    if (d < dMin) ((dMin = d), (mejor = p.barrio))
  }
  return mejor
}
