import type { Amenaza, Inmueble, Nivel } from '../data/schema'

/** Multiplicador climático por amenaza (1 = sin ajuste). Ver model/clima.ts */
export type AjusteClima = Partial<Record<Exclude<Amenaza, 'ninguna'>, number>>

export interface Pesos {
  /** Peso de la vulnerabilidad física (la social es 1 - fisica) */
  fisica: number
}

export const PESOS_DEFAULT: Pesos = { fisica: 0.5 }

export interface Factores {
  A: number
  Vf: number
  Vs: number
}

/**
 * Normalizador de vulnerabilidad: convierte el valor absoluto (0-1) en uno relativo a la ciudad
 * (percentil frente al resto de inmuebles del dataset). Sin normalizador se usa el valor absoluto.
 */
export interface Normalizador {
  Vf: (v: number) => number
  Vs: (v: number) => number
}

export interface Riesgo extends Factores {
  /** Vulnerabilidades absolutas (antes de normalizar a la ciudad) */
  VfAbs: number
  VsAbs: number
  /** Amenaza estructural antes del ajuste climático */
  Abase: number
  /** Multiplicador climático aplicado a la amenaza */
  multClima: number
  score: number
  nivel: Nivel
  /** Factor de vulnerabilidad que más aporta */
  dominante: 'fisica' | 'social'
  /** Desglose legible de cada componente (la amenaza solo con el sample del reto) */
  detalle: { fisica: Record<string, number>; social: Record<string, number>; amenaza?: Record<string, number> }
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

export function nivelDe(score: number): Nivel {
  if (score >= 75) return 'critico'
  if (score >= 50) return 'alto'
  if (score >= 25) return 'medio'
  return 'bajo'
}

/** Factor de pisos según amenaza: una casa de un piso no tiene dónde refugiarse de una inundación. */
function factorPisos(i: Inmueble): number {
  if (i.amenaza_tipo === 'inundacion') return i.pisos <= 1 ? 1 : i.pisos === 2 ? 0.5 : 0.2
  if (i.amenaza_tipo === 'deslizamiento') return i.pisos <= 1 ? 0.6 : i.pisos === 2 ? 0.8 : 1 // más carga sobre la ladera
  return i.pisos <= 1 ? 0.7 : 0.5
}

// ——— Modelo detallado para el sample del reto (variables por inmueble y por hogar) ———

/** Vulnerabilidad del material predominante (sin dato = 0,6: conservador, se pide visita). */
export const VULN_MATERIAL: Record<string, number> = { 'Bloque/concreto': 0.15, Mixto: 0.5, Bahareque: 0.7, Madera: 0.8, 'Materiales recuperados': 1 }
export const VULN_ESTADO: Record<string, number> = { Bueno: 0.1, Regular: 0.5, Malo: 1 }
export const SIN_DATO = 0.6
/** Amenaza base según el nivel del sitio que trae el sample. */
export const AMENAZA_BASE = { alta: 0.85, media: 0.6, baja: 0.35 } as const
/** Máximo de eventos por zona en el sample (2015–2026): escala del historial. */
export const EVENTOS_ZONA_MAX = 15

/** Ajuste del sitio según la variable física de cada amenaza (−0,10 a +0,10). */
export function ajusteSitio(i: Inmueble): number {
  const r = i.reto
  if (!r) return 0
  if (i.amenaza_tipo === 'inundacion' && r.distancia_cauce_m != null) {
    const d = r.distancia_cauce_m
    return d < 30 ? 0.1 : d < 80 ? 0.05 : d < 150 ? 0 : d < 250 ? -0.05 : -0.1
  }
  if (i.amenaza_tipo === 'deslizamiento') {
    const p = r.pendiente_pct
    return p >= 35 ? 0.1 : p >= 25 ? 0.05 : p >= 15 ? 0 : -0.1
  }
  if (i.amenaza_tipo === 'incendio' && r.distancia_vegetacion_m != null) {
    const v = r.distancia_vegetacion_m
    return v < 20 ? 0.1 : v < 60 ? 0.05 : v < 120 ? 0 : -0.1
  }
  return 0
}

function amenazaReto(i: Inmueble) {
  const r = i.reto!
  const detalle = {
    nivel: AMENAZA_BASE[r.nivel_amenaza],
    sitio: ajusteSitio(i),
    historial: 0.05 * clamp01(r.eventos_zona / EVENTOS_ZONA_MAX),
  }
  return { valor: clamp01(detalle.nivel + detalle.sitio + detalle.historial), detalle }
}

function fisicaReto(i: Inmueble) {
  const r = i.reto!
  const proteccion =
    i.amenaza_tipo === 'inundacion' ? (r.alcantarillado ? 0 : 1) : i.amenaza_tipo === 'deslizamiento' ? (r.muro ? 0 : 1) : 0.5
  const detalle = {
    material: 0.25 * (r.material ? (VULN_MATERIAL[r.material] ?? SIN_DATO) : SIN_DATO),
    estado: 0.25 * (r.estado ? VULN_ESTADO[r.estado] : SIN_DATO),
    informalidad: 0.15 * (i.informal ? 1 : 0),
    proteccion: 0.1 * proteccion,
    pisos: 0.1 * factorPisos(i),
    eventos_previos: 0.15 * clamp01(r.eventos_previos / 3),
  }
  return { valor: clamp01(Object.values(detalle).reduce((a, b) => a + b, 0)), detalle }
}

function socialReto(i: Inmueble) {
  const r = i.reto!
  const p = i.personas
  const detalle = {
    menores_mayores: 0.25 * (p ? clamp01(((r.menores_5 + r.adultos_mayores) / p) * 2) : 0),
    discapacidad: 0.15 * (r.discapacidad > 0 ? 1 : 0),
    sisben: 0.25 * clamp01(r.sisben),
    tenencia: 0.1 * clamp01(r.tenencia_insegura),
    hacinamiento: 0.15 * (i.hogares > 0 ? clamp01(p / i.hogares / 6) : 0),
    estrato: 0.1 * clamp01((3 - i.estrato) / 2),
  }
  return { valor: clamp01(Object.values(detalle).reduce((a, b) => a + b, 0)), detalle }
}

export function vulnerabilidadFisica(i: Inmueble): { valor: number; detalle: Record<string, number> } {
  if (i.reto) return fisicaReto(i)
  const detalle = {
    material: 0.45 * clamp01(i.material),
    informalidad: 0.3 * (i.informal ? 1 : 0),
    pisos: 0.25 * factorPisos(i),
  }
  return { valor: clamp01(detalle.material + detalle.informalidad + detalle.pisos), detalle }
}

export function vulnerabilidadSocial(i: Inmueble): { valor: number; detalle: Record<string, number> } {
  if (i.reto) return socialReto(i)
  const hacinamiento = i.hogares > 0 ? clamp01(i.personas / i.hogares / 6) : clamp01(i.personas / 6)
  const detalle = {
    pobreza: 0.35 * clamp01(i.ipm),
    dependientes: 0.25 * clamp01(i.dependientes),
    hacinamiento: 0.2 * hacinamiento,
    estrato: 0.2 * clamp01((6 - i.estrato) / 5),
  }
  return {
    valor: clamp01(detalle.pobreza + detalle.dependientes + detalle.hacinamiento + detalle.estrato),
    detalle,
  }
}

export function scoreDe(f: Factores, pesos: Pesos = PESOS_DEFAULT): number {
  const wf = clamp01(pesos.fisica)
  return 100 * clamp01(f.A) * (wf * clamp01(f.Vf) + (1 - wf) * clamp01(f.Vs))
}

export function amenazaEfectiva(i: Inmueble, clima?: AjusteClima): { A: number; Abase: number; mult: number } {
  if (i.amenaza_tipo === 'ninguna') return { A: 0, Abase: 0, mult: 1 }
  const Abase = i.reto ? amenazaReto(i).valor : clamp01(i.amenaza_nivel)
  const mult = clima?.[i.amenaza_tipo] ?? 1
  return { A: clamp01(Abase * mult), Abase, mult }
}

export function factoresDe(i: Inmueble, clima?: AjusteClima): Factores {
  return {
    A: amenazaEfectiva(i, clima).A,
    Vf: vulnerabilidadFisica(i).valor,
    Vs: vulnerabilidadSocial(i).valor,
  }
}

export function calcularRiesgo(i: Inmueble, pesos: Pesos = PESOS_DEFAULT, clima?: AjusteClima, norm?: Normalizador): Riesgo {
  const vf = vulnerabilidadFisica(i)
  const vs = vulnerabilidadSocial(i)
  const am = amenazaEfectiva(i, clima)
  const f: Factores = { A: am.A, Vf: norm ? norm.Vf(vf.valor) : vf.valor, Vs: norm ? norm.Vs(vs.valor) : vs.valor }
  const score = scoreDe(f, pesos)
  const wf = clamp01(pesos.fisica)
  return {
    ...f,
    VfAbs: vf.valor,
    VsAbs: vs.valor,
    Abase: am.Abase,
    multClima: am.mult,
    score,
    nivel: nivelDe(score),
    dominante: wf * f.Vf >= (1 - wf) * f.Vs ? 'fisica' : 'social',
    detalle: { fisica: vf.detalle, social: vs.detalle, ...(i.reto ? { amenaza: amenazaReto(i).detalle } : {}) },
  }
}

/** Percentil con rango medio (0-1) de v en un arreglo ordenado. */
function rangoMedio(ordenado: number[], v: number): number {
  if (!ordenado.length) return 0.5
  let lo = 0
  let hi = ordenado.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (ordenado[m] < v) lo = m + 1
    else hi = m
  }
  let hasta = lo
  while (hasta < ordenado.length && ordenado[hasta] === v) hasta++
  return (lo + (hasta - lo) / 2) / ordenado.length
}

/**
 * Vulnerabilidad relativa a la ciudad: percentil de cada inmueble expuesto frente al resto.
 * Útil con datos agregados (manzanas), donde los promedios comprimen los valores absolutos.
 */
export function normalizadorRelativo(data: Inmueble[]): Normalizador {
  const expuestos = data.filter((i) => i.amenaza_tipo !== 'ninguna')
  const vf = expuestos.map((i) => vulnerabilidadFisica(i).valor).sort((a, b) => a - b)
  const vs = expuestos.map((i) => vulnerabilidadSocial(i).valor).sort((a, b) => a - b)
  return { Vf: (v) => rangoMedio(vf, v), Vs: (v) => rangoMedio(vs, v) }
}
