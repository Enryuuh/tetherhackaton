import type { Amenaza } from '../data/schema'

/**
 * Cruce con el clima real (NASA POWER, diario).
 * La amenaza base es estructural (dónde está el inmueble); el clima es el detonante:
 * según la fecha, la lluvia acumulada, el calor y los días secos suben o bajan la amenaza.
 */

export interface SerieClima {
  fuente: string
  descargado: string
  fechas: string[] // AAAAMMDD
  lluvia: (number | null)[] // mm/día
  tmax: (number | null)[] // °C
  hr: (number | null)[] // %
  viento: (number | null)[] // m/s
}

export type AmenazaClima = Exclude<Amenaza, 'ninguna'>
export type Multiplicadores = Record<AmenazaClima, number>

export const SIN_CLIMA: Multiplicadores = { inundacion: 1, deslizamiento: 1, incendio: 1 }

/** El multiplicador va de MULT_MIN (clima muy favorable) a MULT_MAX (clima extremo). Índice 0.5 = año típico = ×1. */
export const MULT_MIN = 0.6
export const MULT_MAX = 1.4

export interface EscenarioClima {
  fecha: string // AAAAMMDD
  lluvia1: number
  lluvia3: number
  lluvia30: number
  diasSecos: number
  tmax: number
  hr: number
  /** Índice 0-1 por amenaza (percentil histórico del detonante) */
  indice: Multiplicadores
  mult: Multiplicadores
  explicacion: Record<AmenazaClima, string>
}

export interface Derivados {
  fechas: string[]
  lluvia1: number[]
  lluvia3: number[]
  lluvia30: number[]
  diasSecos: number[]
  tmax: number[]
  hr: number[]
  /** Valores ordenados para calcular percentiles */
  orden: { lluvia3: number[]; lluvia30: number[]; diasSecos: number[]; tmax: number[]; hr: number[] }
}

const val = (x: number | null | undefined, def: number) => (x == null || !Number.isFinite(x) ? def : x)

/** Precalcula acumulados y rachas para toda la serie. */
export function derivar(s: SerieClima): Derivados {
  const n = s.fechas.length
  const lluvia1 = s.lluvia.map((x) => Math.max(0, val(x, 0)))
  const acumulado = (ventana: number) => {
    const out = new Array<number>(n)
    let suma = 0
    for (let i = 0; i < n; i++) {
      suma += lluvia1[i]
      if (i >= ventana) suma -= lluvia1[i - ventana]
      out[i] = Math.max(0, suma)
    }
    return out
  }
  const diasSecos = new Array<number>(n)
  let racha = 0
  for (let i = 0; i < n; i++) {
    racha = lluvia1[i] < 1 ? racha + 1 : 0
    diasSecos[i] = racha
  }
  let ultimaT = 31
  let ultimaH = 80
  const tmax = s.tmax.map((x) => (ultimaT = val(x, ultimaT)))
  const hr = s.hr.map((x) => (ultimaH = val(x, ultimaH)))
  const lluvia3 = acumulado(3)
  const lluvia30 = acumulado(30)
  const ord = (a: number[]) => [...a].sort((x, y) => x - y)
  return {
    fechas: s.fechas,
    lluvia1,
    lluvia3,
    lluvia30,
    diasSecos,
    tmax,
    hr,
    orden: { lluvia3: ord(lluvia3), lluvia30: ord(lluvia30), diasSecos: ord(diasSecos), tmax: ord(tmax), hr: ord(hr) },
  }
}

/** Percentil (rango medio, maneja empates) de v en un arreglo ordenado: 0-1. */
export function percentil(ordenado: number[], v: number): number {
  if (!ordenado.length) return 0.5
  let lo = 0
  let hi = ordenado.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (ordenado[m] < v) lo = m + 1
    else hi = m
  }
  const menores = lo
  let hasta = lo
  while (hasta < ordenado.length && ordenado[hasta] === v) hasta++
  return (menores + (hasta - menores) / 2) / ordenado.length
}

export const multDeIndice = (idx: number) => MULT_MIN + (MULT_MAX - MULT_MIN) * Math.max(0, Math.min(1, idx))

const mm = (x: number) => `${Math.round(x)} mm`
/** «percentil 100» no lo entiende nadie: se dice contra la historia de la serie. */
const pct = (x: number, desde: string) =>
  x >= 0.995 ? `el mayor desde ${desde}` : x <= 0.005 ? `el menor desde ${desde}` : `mayor que el ${Math.round(x * 100)} % de los días desde ${desde}`

/** Índice indexado por la posición i de la serie. */
export function escenarioEn(d: Derivados, i: number): EscenarioClima {
  const p3 = percentil(d.orden.lluvia3, d.lluvia3[i])
  const p30 = percentil(d.orden.lluvia30, d.lluvia30[i])
  const pSeco = percentil(d.orden.diasSecos, d.diasSecos[i])
  const pT = percentil(d.orden.tmax, d.tmax[i])
  const pH = percentil(d.orden.hr, d.hr[i])
  const desde = d.fechas[0]?.slice(0, 4) ?? ''

  const indice: Multiplicadores = {
    // Arroyos: crecientes súbitas por lluvia intensa de los últimos días
    inundacion: 0.75 * p3 + 0.25 * p30,
    // Ladera: suelo saturado por lluvia acumulada del mes, detonada por lluvia reciente
    deslizamiento: 0.6 * p30 + 0.4 * p3,
    // Vegetación: racha seca, calor y aire seco
    incendio: 0.45 * pSeco + 0.3 * pT + 0.25 * (1 - pH),
  }
  const mult: Multiplicadores = {
    inundacion: multDeIndice(indice.inundacion),
    deslizamiento: multDeIndice(indice.deslizamiento),
    incendio: multDeIndice(indice.incendio),
  }
  return {
    fecha: d.fechas[i],
    lluvia1: d.lluvia1[i],
    lluvia3: d.lluvia3[i],
    lluvia30: d.lluvia30[i],
    diasSecos: d.diasSecos[i],
    tmax: d.tmax[i],
    hr: d.hr[i],
    indice,
    mult,
    explicacion: {
      inundacion: `Lluvia de 3 días ${mm(d.lluvia3[i])} (${pct(p3, desde)}), de 30 días ${mm(d.lluvia30[i])}`,
      deslizamiento: `Lluvia de 30 días ${mm(d.lluvia30[i])} (${pct(p30, desde)}): suelo ${p30 > 0.66 ? 'saturado' : p30 > 0.33 ? 'húmedo' : 'seco'}`,
      incendio: `${d.diasSecos[i]} días sin lluvia (${pct(pSeco, desde)}), máx. ${d.tmax[i].toFixed(1)} °C, humedad ${Math.round(d.hr[i])}%`,
    },
  }
}

/** Busca la fecha exacta o la más cercana anterior disponible. */
export function indiceDeFecha(d: Derivados, fecha: string): number {
  let lo = 0
  let hi = d.fechas.length - 1
  if (fecha <= d.fechas[0]) return 0
  if (fecha >= d.fechas[hi]) return hi
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1
    if (d.fechas[m] <= fecha) lo = m
    else hi = m - 1
  }
  return lo
}

export interface MesClima {
  mes: number // 1-12
  lluvia: number // mm promedio del mes
  tmax: number
  mult: Multiplicadores
}

/** Climatología mensual: lluvia promedio y multiplicador típico por amenaza en cada mes. */
export function climatologia(d: Derivados): MesClima[] {
  const acc = Array.from({ length: 12 }, () => ({ lluvia: 0, tmax: 0, n: 0, idx: { inundacion: 0, deslizamiento: 0, incendio: 0 } }))
  const años = new Set<string>()
  for (let i = 30; i < d.fechas.length; i++) {
    const m = +d.fechas[i].slice(4, 6) - 1
    años.add(d.fechas[i].slice(0, 4))
    const e = escenarioEn(d, i)
    const a = acc[m]
    a.lluvia += d.lluvia1[i]
    a.tmax += d.tmax[i]
    a.n++
    for (const k of Object.keys(a.idx) as AmenazaClima[]) a.idx[k] += e.indice[k]
  }
  const nAños = Math.max(1, años.size)
  return acc.map((a, k) => ({
    mes: k + 1,
    lluvia: a.lluvia / nAños,
    tmax: a.n ? a.tmax / a.n : 0,
    mult: {
      inundacion: multDeIndice(a.n ? a.idx.inundacion / a.n : 0.5),
      deslizamiento: multDeIndice(a.n ? a.idx.deslizamiento / a.n : 0.5),
      incendio: multDeIndice(a.n ? a.idx.incendio / a.n : 0.5),
    },
  }))
}

export async function cargarClima(url = '/data/clima/barranquilla.json'): Promise<SerieClima | null> {
  try {
    const r = await fetch(url)
    if (!r.ok) return null
    const t = await r.text()
    if (t.trimStart().startsWith('<')) return null
    return JSON.parse(t) as SerieClima
  } catch {
    return null
  }
}

export const fechaLegible = (f: string) => {
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  return `${+f.slice(6, 8)} ${meses[+f.slice(4, 6) - 1]} ${f.slice(0, 4)}`
}
