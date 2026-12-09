import { claveZona, type Inmueble } from '../data/schema'
import type { InmuebleEvaluado } from './prioritize'
import { AMENAZA_BASE, nivelDe, vulnerabilidadFisica, vulnerabilidadSocial } from './risk'

/**
 * Evaluación del modelo de riesgo (docs/evaluacion-modelo.md): consistencia, sensibilidad a los pesos,
 * estabilidad del orden de zonas, validación contra el historial de emergencias y efecto de los datos vacíos.
 * Funciones puras, sin dependencias, para poder fijar los resultados con tests.
 */

/** Pesos internos de Vf y Vs (los mismos de src/model/risk.ts; documentados en docs/modelo-riesgo.md). */
export const PESOS_VF = { material: 0.25, estado: 0.25, informalidad: 0.15, proteccion: 0.1, pisos: 0.1, eventos_previos: 0.15 }
export const PESOS_VS = { menores_mayores: 0.25, discapacidad: 0.15, sisben: 0.25, tenencia: 0.1, hacinamiento: 0.15, estrato: 0.1 }
type ClaveVf = keyof typeof PESOS_VF
type ClaveVs = keyof typeof PESOS_VS

/** Variables 0–1 de cada inmueble (sin ponderar), reconstruidas del detalle del modelo. */
export interface Variables {
  id: string
  zona: string
  personas: number
  A: number
  /** Amenaza sin el componente de historial (para validar contra emergencias sin circularidad) */
  Asinhist: number
  vf: Record<ClaveVf, number>
  vs: Record<ClaveVs, number>
}

export function variablesDe(i: Inmueble, A: number): Variables {
  const df = vulnerabilidadFisica(i).detalle
  const ds = vulnerabilidadSocial(i).detalle
  const vf = Object.fromEntries((Object.keys(PESOS_VF) as ClaveVf[]).map((k) => [k, (df[k] ?? 0) / PESOS_VF[k]])) as Record<ClaveVf, number>
  const vs = Object.fromEntries((Object.keys(PESOS_VS) as ClaveVs[]).map((k) => [k, (ds[k] ?? 0) / PESOS_VS[k]])) as Record<ClaveVs, number>
  const hist = i.reto ? 0.05 * Math.min(1, i.reto.eventos_zona / 15) : 0
  return { id: i.id, zona: claveZona(i), personas: i.personas, A, Asinhist: Math.max(0, A - hist), vf, vs }
}

/** Percentil con rango medio, como normalizadorRelativo de risk.ts */
export function percentiles(xs: number[]): number[] {
  const o = [...xs].sort((a, b) => a - b)
  return xs.map((v) => {
    let lo = 0
    let hi = o.length
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (o[m] < v) lo = m + 1
      else hi = m
    }
    let h = lo
    while (h < o.length && o[h] === v) h++
    return (lo + (h - lo) / 2) / o.length
  })
}

export interface Opciones {
  w?: number
  pesosVf?: Partial<Record<ClaveVf, number>>
  pesosVs?: Partial<Record<ClaveVs, number>>
  /** Usar la amenaza sin historial y quitar «eventos previos» de Vf (validación sin circularidad) */
  sinHistoria?: boolean
}

/** Puntaje 0–100 de cada inmueble con otros pesos (misma fórmula que la app). */
export function puntajes(vars: Variables[], o: Opciones = {}): number[] {
  const w = o.w ?? 0.5
  const pf = { ...PESOS_VF, ...o.pesosVf }
  const ps = { ...PESOS_VS, ...o.pesosVs }
  if (o.sinHistoria) pf.eventos_previos = 0
  const sf = Object.values(pf).reduce((a, b) => a + b, 0)
  const ss = Object.values(ps).reduce((a, b) => a + b, 0)
  const vfAbs = vars.map((v) => (Object.keys(pf) as ClaveVf[]).reduce((a, k) => a + pf[k] * v.vf[k], 0) / sf)
  const vsAbs = vars.map((v) => (Object.keys(ps) as ClaveVs[]).reduce((a, k) => a + ps[k] * v.vs[k], 0) / ss)
  const Vf = percentiles(vfAbs)
  const Vs = percentiles(vsAbs)
  return vars.map((v, k) => 100 * (o.sinHistoria ? v.Asinhist : v.A) * (w * Vf[k] + (1 - w) * Vs[k]))
}

/** Orden de zonas por personas en riesgo Σ(puntaje/100 × personas), como prioritize.ts */
export function ordenZonas(vars: Variables[], s: number[]): string[] {
  const acc = new Map<string, number>()
  vars.forEach((v, k) => acc.set(v.zona, (acc.get(v.zona) ?? 0) + (s[k] / 100) * v.personas))
  return [...acc.entries()].sort((a, b) => b[1] - a[1]).map(([z]) => z)
}

function rangos(xs: number[]): number[] {
  const idx = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0])
  const r = new Array<number>(xs.length)
  for (let i = 0; i < idx.length; ) {
    let j = i
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++
    for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1
    i = j + 1
  }
  return r
}

/** Correlación de Spearman (con empates) */
export function spearman(a: number[], b: number[]): number {
  const ra = rangos(a)
  const rb = rangos(b)
  const n = a.length
  const ma = ra.reduce((x, y) => x + y, 0) / n
  const mb = rb.reduce((x, y) => x + y, 0) / n
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < n; i++) {
    num += (ra[i] - ma) * (rb[i] - mb)
    da += (ra[i] - ma) ** 2
    db += (rb[i] - mb) ** 2
  }
  return da && db ? num / Math.sqrt(da * db) : 0
}

/** Kendall tau-b entre dos órdenes de los mismos elementos */
export function kendall(ordenA: string[], ordenB: string[]): number {
  const pos = new Map(ordenB.map((z, k) => [z, k]))
  const b = ordenA.map((z) => pos.get(z) ?? 0)
  let c = 0
  let d = 0
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) (b[j] > b[i] ? c++ : b[j] < b[i] ? d++ : 0)
  return c + d ? (c - d) / (c + d) : 0
}

/** Área bajo la curva ROC: probabilidad de que un positivo tenga mayor puntaje que un negativo */
export function auc(puntaje: number[], positivo: boolean[]): number {
  const r = rangos(puntaje)
  const n1 = positivo.filter(Boolean).length
  const n0 = positivo.length - n1
  if (!n1 || !n0) return 0.5
  const suma = r.reduce((a, x, i) => a + (positivo[i] ? x : 0), 0)
  return (suma - (n1 * (n1 + 1)) / 2) / (n1 * n0)
}

export const jaccard = (a: Set<string>, b: Set<string>) => {
  let i = 0
  for (const x of a) if (b.has(x)) i++
  const u = a.size + b.size - i
  return u ? i / u : 1
}

/** Generador pseudoaleatorio reproducible (mulberry32) */
export function aleatorio(semilla: number): () => number {
  let s = semilla >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface ResultadoMonteCarlo {
  simulaciones: number
  /** Spearman mediano y percentil 5 de los puntajes frente al modelo base */
  spearmanMediano: number
  spearmanP5: number
  /** Kendall mediano del orden de zonas */
  kendallZonas: number
  /** Veces (0–1) que cada zona del top 3 base sigue en el top 3 */
  top3Estable: Record<string, number>
  /** Veces (0–1) que la zona #1 sigue siendo la #1 */
  primeraEstable: number
  /** Jaccard medio del conjunto de críticos */
  jaccardCriticos: number
}

/** Cada peso interno de Vf y Vs varía ±variacion (uniforme) y w entre 0,35 y 0,65; se renormaliza. */
export function monteCarlo(vars: Variables[], n = 1000, variacion = 0.3, semilla = 2026): ResultadoMonteCarlo {
  const azar = aleatorio(semilla)
  const base = puntajes(vars)
  const ordenBase = ordenZonas(vars, base)
  const top3 = ordenBase.slice(0, 3)
  const critBase = new Set(vars.filter((_, k) => base[k] >= 75).map((v) => v.id))
  const sp: number[] = []
  const kz: number[] = []
  const jc: number[] = []
  const enTop = Object.fromEntries(top3.map((z) => [z, 0]))
  let primera = 0
  const varia = <T extends Record<string, number>>(p: T) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v * (1 - variacion + 2 * variacion * azar())])) as T
  for (let i = 0; i < n; i++) {
    const s = puntajes(vars, { w: 0.35 + 0.3 * azar(), pesosVf: varia(PESOS_VF), pesosVs: varia(PESOS_VS) })
    sp.push(spearman(base, s))
    const oz = ordenZonas(vars, s)
    kz.push(kendall(ordenBase, oz))
    for (const z of top3) if (oz.slice(0, 3).includes(z)) enTop[z]++
    if (oz[0] === ordenBase[0]) primera++
    jc.push(jaccard(critBase, new Set(vars.filter((_, k) => s[k] >= 75).map((v) => v.id))))
  }
  const ord = (xs: number[]) => [...xs].sort((a, b) => a - b)
  const med = (xs: number[]) => ord(xs)[Math.floor(xs.length / 2)]
  return {
    simulaciones: n,
    spearmanMediano: med(sp),
    spearmanP5: ord(sp)[Math.floor(n * 0.05)],
    kendallZonas: med(kz),
    top3Estable: Object.fromEntries(top3.map((z) => [z, enTop[z] / n])),
    primeraEstable: primera / n,
    jaccardCriticos: jc.reduce((a, b) => a + b, 0) / n,
  }
}

/** Nivel según el puntaje (para contar críticos en variantes) */
export const nivelesDe = (s: number[]) => {
  const c = { bajo: 0, medio: 0, alto: 0, critico: 0 }
  for (const x of s) c[nivelDe(x)]++
  return c
}

/** Cuántos inmuebles serían críticos según el valor asignado a material o estado vacíos */
export function sensibilidadSinDato(evaluados: InmuebleEvaluado[], valores = [0.4, 0.6, 0.8]): { valor: number; criticos: number; criticosConVacios: number }[] {
  const expuestos = evaluados.filter((e) => e.inmueble.amenaza_tipo !== 'ninguna')
  return valores.map((sd) => {
    const vars = expuestos.map((e) => {
      const v = variablesDe(e.inmueble, e.riesgo.A)
      const r = e.inmueble.reto
      if (r && !r.material) v.vf.material = sd
      if (r && !r.estado) v.vf.estado = sd
      return v
    })
    const s = puntajes(vars)
    const conVacio = expuestos.map((e) => !!e.inmueble.reto && (!e.inmueble.reto.material || !e.inmueble.reto.estado))
    return { valor: sd, criticos: s.filter((x) => x >= 75).length, criticosConVacios: s.filter((x, k) => x >= 75 && conVacio[k]).length }
  })
}

/** Amenaza base por nivel, para el contraste «solo amenaza» */
export const amenazaSolo = (i: Inmueble) => (i.reto ? AMENAZA_BASE[i.reto.nivel_amenaza] : i.amenaza_nivel)
