import type { Medida } from '../data/schema'
import { COSTO_UNITARIO } from './measures'
import type { ResultadoPlan } from './prioritize'

/**
 * Mezcla de financiamiento público-privada por medida.
 * Los porcentajes son una PROPUESTA del equipo (supuesto explícito), no compromisos de ninguna entidad.
 * Fuentes y precedentes: docs/financiamiento.md
 */
export type TipoFuente = 'publico' | 'multilateral' | 'beneficiarios' | 'privado'

export const TIPO_FUENTE_LABEL: Record<TipoFuente, string> = {
  publico: 'Público directo',
  multilateral: 'Banca de desarrollo y cooperación',
  beneficiarios: 'Beneficiarios (valorización)',
  privado: 'Privado',
}

export const TIPO_FUENTE_COLOR: Record<TipoFuente, string> = {
  publico: '#38bdf8',
  multilateral: '#818cf8',
  beneficiarios: '#fcc84a',
  privado: '#2dd4a7',
}

export interface Fuente {
  fuente: string
  tipo: TipoFuente
  pct: number
}

export const MEZCLA: Record<Medida, Fuente[]> = {
  mitigar: [
    { fuente: 'Contribución de valorización', tipo: 'beneficiarios', pct: 0.3 },
    { fuente: 'Crédito de banca de desarrollo (BID, FDN, CAF)', tipo: 'multilateral', pct: 0.35 },
    { fuente: 'Fondo Distrital de Gestión del Riesgo y presupuesto', tipo: 'publico', pct: 0.2 },
    { fuente: 'APP, operador de alcantarillado y gremios', tipo: 'privado', pct: 0.15 },
  ],
  reubicar: [
    { fuente: 'Subsidio familiar de vivienda (nación y Distrito)', tipo: 'publico', pct: 0.5 },
    { fuente: 'Cajas de compensación', tipo: 'privado', pct: 0.2 },
    { fuente: 'Constructoras VIS y ahorro o crédito del hogar', tipo: 'privado', pct: 0.15 },
    { fuente: 'Fondo Adaptación y cooperación internacional', tipo: 'multilateral', pct: 0.15 },
  ],
  comunicar: [
    { fuente: 'Aseguradoras, operadores móviles y RSE', tipo: 'privado', pct: 0.7 },
    { fuente: 'Distrito (simulacros, gestores comunitarios)', tipo: 'publico', pct: 0.3 },
  ],
  vigilar: [{ fuente: 'Fondo Distrital de Gestión del Riesgo', tipo: 'publico', pct: 1 }],
}

/**
 * Referencia internacional de pérdidas evitadas por cada $1 invertido en mitigación:
 * ≈ 4 (NIBS 2019 para infraestructura y refuerzo; Banco Mundial, Lifelines 2019). Se usa el valor conservador.
 */
export const BENEFICIO_POR_PESO = 4

export interface Financiamiento {
  total: number
  porTipo: Record<TipoFuente, number>
  porFuente: { fuente: string; tipo: TipoFuente; monto: number; medida: Medida }[]
  porMedida: Partial<Record<Medida, number>>
  perdidasEvitadas: number
}

/** Reparte el costo de las zonas EN EL PLAN según la mezcla de cada medida. */
export function financiar(r: ResultadoPlan): Financiamiento {
  const porMedida: Partial<Record<Medida, number>> = {}
  for (const e of r.inmuebles) {
    if (!e.enPlan) continue
    porMedida[e.medida] = (porMedida[e.medida] ?? 0) + COSTO_UNITARIO[e.medida] * Math.max(1, e.inmueble.hogares)
  }
  const porTipo: Record<TipoFuente, number> = { publico: 0, multilateral: 0, beneficiarios: 0, privado: 0 }
  const porFuente: Financiamiento['porFuente'] = []
  let total = 0
  for (const [medida, costo] of Object.entries(porMedida) as [Medida, number][]) {
    total += costo
    for (const f of MEZCLA[medida]) {
      const monto = costo * f.pct
      porTipo[f.tipo] += monto
      porFuente.push({ fuente: f.fuente, tipo: f.tipo, monto, medida })
    }
  }
  porFuente.sort((a, b) => b.monto - a.monto)
  return { total, porTipo, porFuente, porMedida, perdidasEvitadas: total * BENEFICIO_POR_PESO }
}
