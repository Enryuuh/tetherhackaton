import type { Fila, ZonaReto } from '../data/reto'
import type { Inmueble } from '../data/schema'

/**
 * Alerta temprana por lluvia (bonus del reto): una zona entra en alerta cuando la lluvia de la hora
 * en su estación supera su umbral (umbral_lluvia_mm_h del GeoJSON). Las zonas de incendio no tienen umbral.
 */
export interface SerieLluvia {
  /** Horas en orden («2026-09-03 15:00») */
  horas: string[]
  /** mm por hora y por estación: lluvia.get(estacion)[k] */
  porEstacion: Map<string, number[]>
  /** Estación que cubre cada zona */
  estacionDeZona: Map<string, string>
}

export function armarSerie(lluvia: Fila[], estaciones: Fila[]): SerieLluvia {
  const horas = [...new Set(lluvia.map((f) => f.fecha_hora))].sort()
  const idx = new Map(horas.map((h, k) => [h, k]))
  const porEstacion = new Map<string, number[]>()
  for (const f of lluvia) {
    const arr = porEstacion.get(f.id_estacion) ?? new Array(horas.length).fill(0)
    arr[idx.get(f.fecha_hora)!] = parseFloat(f.lluvia_mm) || 0
    porEstacion.set(f.id_estacion, arr)
  }
  const estacionDeZona = new Map<string, string>()
  for (const e of estaciones) for (const z of e.zonas_cubiertas.split(',')) estacionDeZona.set(z.trim(), e.id_estacion)
  return { horas, porEstacion, estacionDeZona }
}

export interface ZonaEnAlerta {
  zona: ZonaReto
  estacion: string
  lluvia: number
  umbral: number
  /** Inmuebles y personas de la zona */
  inmuebles: number
  personas: number
  /** Hogares que autorizaron mensajes y por qué canal (solo a ellos se les escribe) */
  notificables: number
  canales: Record<string, number>
  /** Hogares sin autorización: reciben solo la alerta general de la zona (perifoneo, radio) */
  sinAutorizacion: number
}

export function zonasEnAlerta(s: SerieLluvia, k: number, zonas: ZonaReto[], data: Inmueble[]): ZonaEnAlerta[] {
  const out: ZonaEnAlerta[] = []
  for (const z of zonas) {
    if (z.umbral_lluvia_mm_h == null) continue
    const est = s.estacionDeZona.get(z.id_zona)
    if (!est) continue
    const mm = s.porEstacion.get(est)?.[k] ?? 0
    if (mm < z.umbral_lluvia_mm_h) continue
    const items = data.filter((i) => i.reto?.id_zona === z.id_zona)
    const canales: Record<string, number> = {}
    let notificables = 0
    for (const i of items) {
      notificables += i.reto!.hogares_notificables
      for (const [c, n] of Object.entries(i.reto!.canales)) canales[c] = (canales[c] ?? 0) + n
    }
    const hogares = items.reduce((a, i) => a + i.hogares, 0)
    out.push({
      zona: z,
      estacion: est,
      lluvia: mm,
      umbral: z.umbral_lluvia_mm_h,
      inmuebles: items.length,
      personas: items.reduce((a, i) => a + i.personas, 0),
      notificables,
      canales,
      sinAutorizacion: hogares - notificables,
    })
  }
  return out.sort((a, b) => b.lluvia / b.umbral - a.lluvia / a.umbral)
}

/** Horas en que al menos una zona supera su umbral (para saltar directo a los eventos). */
export function horasConAlerta(s: SerieLluvia, zonas: ZonaReto[]): number[] {
  const out: number[] = []
  for (let k = 0; k < s.horas.length; k++) {
    const hay = zonas.some((z) => {
      if (z.umbral_lluvia_mm_h == null) return false
      const est = s.estacionDeZona.get(z.id_zona)
      return est != null && (s.porEstacion.get(est)?.[k] ?? 0) >= z.umbral_lluvia_mm_h
    })
    if (hay) out.push(k)
  }
  return out
}

/** Mensaje general de la zona (no lleva datos personales, puede ir por cualquier canal). */
export function mensajeZona(a: ZonaEnAlerta, hora: string): string {
  return `ALERTA POR LLUVIA · ${a.zona.id_zona} ${a.zona.nombre}\n${hora}: ${a.lluvia.toFixed(1)} mm en una hora (umbral ${a.umbral} mm).\nAléjese del cauce y de la ladera, desconecte la energía y tenga lista la maleta de emergencia.\nEmergencias: línea 123.`
}
