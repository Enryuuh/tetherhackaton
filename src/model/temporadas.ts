import { AMENAZA_LABEL, claveZona, type Amenaza } from '../data/schema'
import type { InmuebleEvaluado, Zona } from './prioritize'

/**
 * Alertas por temporada: qué amenaza se activa cada mes en Barranquilla y qué mensaje (simulado) recibe cada zona.
 * Climatología: lluvia media mensual de NASA POWER (2001–2025, public/data/clima/barranquilla.json), calculada el
 * 9 de diciembre de 2026. Las recomendaciones siguen las guías de la UNGRD para cada amenaza.
 */

type AmenazaReal = Exclude<Amenaza, 'ninguna'>

/** Lluvia media mensual (mm), enero a diciembre. NASA POWER 2001–2025. */
export const LLUVIA_MENSUAL_MM = [10, 6, 9, 44, 159, 128, 134, 148, 166, 227, 146, 35]
const PICO = Math.max(...LLUVIA_MENSUAL_MM)

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export interface Temporada {
  id: 'seca' | 'lluvias1' | 'veranillo' | 'lluvias2'
  nombre: string
  meses: number[]
  amenazas: AmenazaReal[]
}

export const TEMPORADAS: Temporada[] = [
  { id: 'seca', nombre: 'Temporada seca', meses: [12, 1, 2, 3], amenazas: ['incendio'] },
  { id: 'lluvias1', nombre: 'Primera temporada de lluvias', meses: [4, 5], amenazas: ['inundacion', 'deslizamiento'] },
  { id: 'veranillo', nombre: 'Veranillo de San Juan (lluvias moderadas)', meses: [6, 7], amenazas: ['inundacion', 'deslizamiento'] },
  { id: 'lluvias2', nombre: 'Segunda temporada de lluvias (la más fuerte)', meses: [8, 9, 10, 11], amenazas: ['inundacion', 'deslizamiento'] },
]

export const temporadaDe = (mes: number): Temporada => TEMPORADAS.find((t) => t.meses.includes(mes)) ?? TEMPORADAS[0]

/** Intensidad 0–1 de la amenaza en ese mes: lluvia relativa al pico para agua y ladera; sequía para incendio. */
export function intensidad(amenaza: AmenazaReal, mes: number): number {
  const mm = LLUVIA_MENSUAL_MM[mes - 1]
  if (amenaza === 'incendio') return Math.max(0, Math.min(1, 1 - mm / 50))
  return mm / PICO
}

/** Recomendaciones cortas por amenaza (para mensajes y para la consulta ciudadana) */
export const RECOMENDACIONES: Record<AmenazaReal, string[]> = {
  inundacion: ['No cruces el arroyo a pie ni en carro, aunque parezca poco profundo.', 'Ten lista una mochila con documentos, linterna, agua y medicinas.', 'Sube del piso los electrodomésticos y no arrojes basura al arroyo.'],
  deslizamiento: ['Revisa si hay grietas nuevas en paredes, pisos o en el terreno.', 'Si el terreno suena o se mueve, sal de inmediato hacia un lado, nunca ladera abajo.', 'Lleva el agua lluvia a los desagües: el agua suelta ablanda el suelo.'],
  incendio: ['No quemes basura ni hojas.', 'Mantén limpio de maleza el frente de tu casa y los lotes cercanos.', 'Si ves humo o fuego en la vegetación, llama al 123.'],
}

export type NivelAlerta = 'roja' | 'naranja' | 'amarilla'

export interface AlertaTemporada {
  zona: string
  amenaza: AmenazaReal
  nivel: NivelAlerta
  personas: number
  criticos: number
  hogaresNotificables: number
  canales: Record<string, number>
  /** Texto para WhatsApp */
  mensaje: string
  /** Versión corta para SMS (≤ 160 caracteres) */
  sms: string
}

/** Nivel de alerta de una zona en el mes: intensidad de la temporada y si la zona tiene inmuebles críticos */
export function nivelAlerta(intens: number, criticos: number, scoreMedio: number): NivelAlerta | null {
  if (intens >= 0.6 && (criticos > 0 || scoreMedio >= 50)) return 'roja'
  if (intens >= 0.6 || (intens >= 0.3 && criticos > 0)) return 'naranja'
  if (intens >= 0.2) return 'amarilla'
  return null
}

const nombreCorto = (z: string) => z.replace(/^Z[A-Z]-\d+\s*/, '')

/** Alertas de temporada para cada zona cuyo tipo de amenaza está activo en el mes (envío simulado). */
export function alertasTemporada(zonas: Zona[], inmuebles: InmuebleEvaluado[], mes: number): AlertaTemporada[] {
  const t = temporadaDe(mes)
  const porZona = new Map<string, InmuebleEvaluado[]>()
  for (const e of inmuebles) {
    if (e.inmueble.amenaza_tipo === 'ninguna') continue
    const k = claveZona(e.inmueble)
    porZona.set(k, [...(porZona.get(k) ?? []), e])
  }
  const orden: Record<NivelAlerta, number> = { roja: 0, naranja: 1, amarilla: 2 }
  const out: AlertaTemporada[] = []
  for (const z of zonas) {
    const am = z.amenazaDominante as AmenazaReal
    if (!t.amenazas.includes(am)) continue
    const nivel = nivelAlerta(intensidad(am, mes), z.niveles.critico, z.scoreMedio)
    if (!nivel) continue
    const items = porZona.get(z.barrio) ?? []
    const canales: Record<string, number> = {}
    let notificables = 0
    for (const e of items) {
      const r = e.inmueble.reto
      if (!r) continue
      notificables += r.hogares_notificables
      for (const [c, n] of Object.entries(r.canales)) canales[c] = (canales[c] ?? 0) + n
    }
    const [r1, r2] = RECOMENDACIONES[am]
    const titulo = nivel === 'roja' ? 'ALERTA ROJA' : nivel === 'naranja' ? 'Alerta naranja' : 'Aviso preventivo'
    out.push({
      zona: z.barrio,
      amenaza: am,
      nivel,
      personas: z.personasExpuestas,
      criticos: z.niveles.critico,
      hogaresNotificables: notificables,
      canales,
      mensaje: `Previene Quilla · ${titulo} por ${AMENAZA_LABEL[am].toLowerCase()} en ${nombreCorto(z.barrio)}. ${MESES[mes - 1][0].toUpperCase() + MESES[mes - 1].slice(1)}: ${t.nombre.toLowerCase()}. ${r1} ${r2} Emergencias: 123.`,
      sms: `${titulo} ${AMENAZA_LABEL[am].toLowerCase()} ${nombreCorto(z.barrio)}. ${r1} Emergencias 123.`.slice(0, 160),
    })
  }
  return out.sort((a, b) => orden[a.nivel] - orden[b.nivel] || b.personas - a.personas)
}
