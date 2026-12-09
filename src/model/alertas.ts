import { AMENAZA_LABEL, type Amenaza } from '../data/schema'
import type { AmenazaClima, Multiplicadores } from './clima'
import type { ResultadoPlan } from './prioritize'

/**
 * Alertas tempranas a partir del escenario climático (NASA POWER).
 * Regla explicable: una amenaza entra en alerta cuando su detonante climático está por encima de lo normal
 * (multiplicador ≥ 1,15 → naranja; ≥ 1,3 → roja). Se avisa a los barrios con inmuebles en nivel alto o crítico
 * para esa amenaza, ordenados por personas en riesgo.
 * Es un prototipo: no envía mensajes, prepara a quién avisar y el texto.
 */
export const UMBRAL_NARANJA = 1.15
export const UMBRAL_ROJA = 1.3

export type NivelAlerta = 'naranja' | 'roja'

export interface BarrioAlerta {
  barrio: string
  localidad: string
  personas: number
  criticos: number
  altos: number
}

export interface Alerta {
  amenaza: AmenazaClima
  nivel: NivelAlerta
  mult: number
  barrios: BarrioAlerta[]
  personas: number
  /** Texto listo para compartir por los canales de la comunidad */
  mensaje: string
}

const RECOMENDACION: Record<AmenazaClima, string> = {
  inundacion: 'No cruce arroyos ni calles con corriente, suba enseres y documentos, y esté atento a la orden de evacuación.',
  deslizamiento: 'Revise grietas en muros y terreno, evite estar bajo taludes y, si oye crujidos o ve grietas nuevas, salga y avise.',
  incendio: 'No queme basura ni maleza, mantenga despejados los lotes y avise de inmediato si ve humo.',
}

export function nivelAlerta(mult: number): NivelAlerta | null {
  if (mult >= UMBRAL_ROJA) return 'roja'
  if (mult >= UMBRAL_NARANJA) return 'naranja'
  return null
}

export function calcularAlertas(r: ResultadoPlan, mult: Multiplicadores | undefined, fechaTexto = '', maxBarriosMensaje = 6): Alerta[] {
  if (!mult) return []
  const alertas: Alerta[] = []
  for (const amenaza of Object.keys(mult) as AmenazaClima[]) {
    const nivel = nivelAlerta(mult[amenaza])
    if (!nivel) continue
    const porBarrio = new Map<string, BarrioAlerta>()
    for (const e of r.inmuebles) {
      if (e.inmueble.amenaza_tipo !== (amenaza as Amenaza)) continue
      const n = e.riesgo.nivel
      if (n !== 'alto' && n !== 'critico') continue
      const b = porBarrio.get(e.inmueble.barrio) ?? { barrio: e.inmueble.barrio, localidad: e.inmueble.localidad, personas: 0, criticos: 0, altos: 0 }
      b.personas += e.inmueble.personas
      if (n === 'critico') b.criticos++
      else b.altos++
      porBarrio.set(b.barrio, b)
    }
    const barrios = [...porBarrio.values()].sort((a, b) => b.criticos - a.criticos || b.personas - a.personas)
    if (!barrios.length) continue
    const personas = barrios.reduce((a, b) => a + b.personas, 0)
    const nombres = barrios.slice(0, maxBarriosMensaje).map((b) => b.barrio)
    const resto = barrios.length - nombres.length
    const mensaje =
      // Una línea por idea: se lee igual por WhatsApp que por perifoneo
      `ALERTA ${nivel.toUpperCase()} POR ${AMENAZA_LABEL[amenaza].toUpperCase()}${fechaTexto ? ` · ${fechaTexto}` : ''}
` +
      `Barrios: ${nombres.join(', ')}${resto > 0 ? ` y ${resto} más (${barrios.length} en total)` : ''}.
` +
      `${RECOMENDACION[amenaza]}
` +
      `Emergencias: línea 123.`
    alertas.push({ amenaza, nivel, mult: mult[amenaza], barrios, personas, mensaje })
  }
  return alertas.sort((a, b) => b.mult - a.mult)
}
