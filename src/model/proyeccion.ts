import { escenarioEn, multDeIndice, type AmenazaClima, type Derivados, type Multiplicadores } from './clima'

/**
 * Proyección del clima a años futuros a partir de la historia (NASA POWER, 2001 en adelante).
 *
 * Método (estadístico, no un escenario climático oficial):
 * 1. Por cada año completo se calculan indicadores: lluvia anual, mayor aguacero de 3 días, mayor lluvia de
 *    30 días, máxima media, racha seca más larga y el índice medio de cada amenaza (el mismo índice 0–1 que
 *    usa el ajuste climático de la app: percentil del detonante frente a toda la serie).
 * 2. Tendencia de Theil–Sen (mediana de las pendientes entre todos los pares de años): no se deja arrastrar
 *    por años extremos de El Niño / La Niña, como 2010–2011 o 2020–2021.
 * 3. Mann–Kendall para decir si la tendencia es significativa (90 %), con su intervalo de confianza.
 * 4. Valor proyectado al año Y = mediana de la serie + pendiente × (Y − año central). El índice proyectado de
 *    cada amenaza pasa por la misma función que el resto de la app (multDeIndice) y da el multiplicador.
 */

export interface Tendencia {
  /** Cambio por año (unidades del indicador) */
  pendiente: number
  /** Intervalo de confianza del 90 % de la pendiente */
  pendienteMin: number
  pendienteMax: number
  /** Valor en el año central (mediana de la serie, anclada al año central) */
  centro: number
  añoCentral: number
  /** Estadístico Z de Mann–Kendall y si la tendencia es significativa al 90 % (|Z| > 1,645) */
  z: number
  significativa: boolean
}

export interface IndicadoresAño {
  año: number
  lluviaAnual: number
  maxLluvia3: number
  maxLluvia30: number
  tmaxMedia: number
  rachaSecaMax: number
  indice: Multiplicadores
}

export type ClaveIndicador = 'lluviaAnual' | 'maxLluvia3' | 'maxLluvia30' | 'tmaxMedia' | 'rachaSecaMax'

export interface Proyeccion {
  años: IndicadoresAño[]
  tendencias: Record<ClaveIndicador, Tendencia>
  tendenciaIndice: Record<AmenazaClima, Tendencia>
}

export interface AñoProyectado {
  año: number
  valores: Record<ClaveIndicador, { valor: number; min: number; max: number }>
  indice: Multiplicadores
  mult: Multiplicadores
  /** Multiplicador con la pendiente en el extremo bajo y alto de su intervalo */
  multMin: Multiplicadores
  multMax: Multiplicadores
}

const AMENAZAS: AmenazaClima[] = ['inundacion', 'deslizamiento', 'incendio']
const Z90 = 1.645

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b)
  const m = o.length >> 1
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}

/** Theil–Sen con intervalo de confianza y prueba de Mann–Kendall (sin corrección por empates: series continuas). */
export function theilSen(xs: number[], ys: number[]): Tendencia {
  const n = xs.length
  const pendientes: number[] = []
  let s = 0
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (xs[j] !== xs[i]) pendientes.push((ys[j] - ys[i]) / (xs[j] - xs[i]))
      s += Math.sign(ys[j] - ys[i])
    }
  pendientes.sort((a, b) => a - b)
  const N = pendientes.length
  const pendiente = N ? mediana(pendientes) : 0
  const varS = (n * (n - 1) * (2 * n + 5)) / 18
  const z = varS > 0 ? (s > 0 ? (s - 1) / Math.sqrt(varS) : s < 0 ? (s + 1) / Math.sqrt(varS) : 0) : 0
  // Intervalo de Sen: rangos (N ∓ C)/2 en las pendientes ordenadas
  const C = Z90 * Math.sqrt(varS)
  const lo = Math.max(0, Math.min(N - 1, Math.round((N - C) / 2) - 1))
  const hi = Math.max(0, Math.min(N - 1, Math.round((N + C) / 2)))
  const añoCentral = n ? mediana(xs) : 0
  // Recta que pasa por la mediana de los residuos (ys − pendiente·xs)
  const intercepto = n ? mediana(ys.map((y, k) => y - pendiente * xs[k])) : 0
  return {
    pendiente,
    pendienteMin: N ? pendientes[lo] : 0,
    pendienteMax: N ? pendientes[hi] : 0,
    centro: intercepto + pendiente * añoCentral,
    añoCentral,
    z,
    significativa: Math.abs(z) > Z90,
  }
}

/** Indicadores de cada año completo de la serie (≥ 360 días; el primer año arranca tras 30 días de acumulado). */
export function indicadoresAnuales(d: Derivados): IndicadoresAño[] {
  const porAño = new Map<number, number[]>()
  for (let i = 30; i < d.fechas.length; i++) {
    const a = +d.fechas[i].slice(0, 4)
    const arr = porAño.get(a) ?? []
    arr.push(i)
    porAño.set(a, arr)
  }
  const out: IndicadoresAño[] = []
  for (const [año, idx] of porAño) {
    if (idx.length < 330) continue
    // El primer año pierde los 30 días iniciales: se acepta si tiene ≥ 330 días, el resto debe estar completo
    if (idx.length < 360 && año !== +d.fechas[0].slice(0, 4)) continue
    let lluvia = 0
    let t = 0
    let max3 = 0
    let max30 = 0
    let racha = 0
    const ind = { inundacion: 0, deslizamiento: 0, incendio: 0 }
    for (const i of idx) {
      lluvia += d.lluvia1[i]
      t += d.tmax[i]
      max3 = Math.max(max3, d.lluvia3[i])
      max30 = Math.max(max30, d.lluvia30[i])
      racha = Math.max(racha, d.diasSecos[i])
      const e = escenarioEn(d, i)
      for (const k of AMENAZAS) ind[k] += e.indice[k]
    }
    const n = idx.length
    out.push({
      año,
      // Lluvia anual llevada a 365 días si el año está incompleto (solo el primero)
      lluviaAnual: (lluvia * 365) / n,
      maxLluvia3: max3,
      maxLluvia30: max30,
      tmaxMedia: t / n,
      rachaSecaMax: racha,
      indice: { inundacion: ind.inundacion / n, deslizamiento: ind.deslizamiento / n, incendio: ind.incendio / n },
    })
  }
  return out.sort((a, b) => a.año - b.año)
}

const cache = new WeakMap<Derivados, Proyeccion>()

export function proyeccionDe(d: Derivados): Proyeccion {
  const c = cache.get(d)
  if (c) return c
  const años = indicadoresAnuales(d)
  const xs = años.map((a) => a.año)
  const t = (f: (a: IndicadoresAño) => number) => theilSen(xs, años.map(f))
  const p: Proyeccion = {
    años,
    tendencias: {
      lluviaAnual: t((a) => a.lluviaAnual),
      maxLluvia3: t((a) => a.maxLluvia3),
      maxLluvia30: t((a) => a.maxLluvia30),
      tmaxMedia: t((a) => a.tmaxMedia),
      rachaSecaMax: t((a) => a.rachaSecaMax),
    },
    tendenciaIndice: {
      inundacion: t((a) => a.indice.inundacion),
      deslizamiento: t((a) => a.indice.deslizamiento),
      incendio: t((a) => a.indice.incendio),
    },
  }
  cache.set(d, p)
  return p
}

const valorEn = (t: Tendencia, año: number, pendiente = t.pendiente) => t.centro + pendiente * (año - t.añoCentral)
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

/** Clima esperado en un año futuro según la tendencia de la serie histórica. */
export function proyectarAño(p: Proyeccion, año: number): AñoProyectado {
  const valores = {} as AñoProyectado['valores']
  for (const k of Object.keys(p.tendencias) as ClaveIndicador[]) {
    const t = p.tendencias[k]
    const a = valorEn(t, año, t.pendienteMin)
    const b = valorEn(t, año, t.pendienteMax)
    valores[k] = { valor: Math.max(0, valorEn(t, año)), min: Math.max(0, Math.min(a, b)), max: Math.max(0, Math.max(a, b)) }
  }
  const indice = {} as Multiplicadores
  const mult = {} as Multiplicadores
  const multMin = {} as Multiplicadores
  const multMax = {} as Multiplicadores
  for (const k of AMENAZAS) {
    const t = p.tendenciaIndice[k]
    // Se proyecta el cambio del índice respecto a un año típico (0,5 = ×1): así «hoy» queda en ×1
    const delta = (pend: number) => valorEn(t, año, pend) - valorEn(t, añoActual(p), pend)
    indice[k] = clamp01(0.5 + delta(t.pendiente))
    mult[k] = multDeIndice(indice[k])
    const m1 = multDeIndice(clamp01(0.5 + delta(t.pendienteMin)))
    const m2 = multDeIndice(clamp01(0.5 + delta(t.pendienteMax)))
    multMin[k] = Math.min(m1, m2)
    multMax[k] = Math.max(m1, m2)
  }
  return { año, valores, indice, mult, multMin, multMax }
}

/** Último año completo de la serie: la referencia («hoy») contra la que se mide el cambio. */
export const añoActual = (p: Proyeccion) => p.años.at(-1)?.año ?? new Date().getFullYear()

export const AÑOS_PROYECCION = [2030, 2035, 2040, 2050]
