import type { Amenaza, Inmueble, Medida, Nivel } from '../data/schema'
import { claveZona, NIVELES } from '../data/schema'
import { calcularRiesgo, nivelDe, normalizadorRelativo, scoreDe, type AjusteClima, type Pesos, type Riesgo } from './risk'
import { aplicarMedida, COSTO_UNITARIO, decidirMedida, type Decision } from './measures'

export interface InmuebleEvaluado {
  inmueble: Inmueble
  riesgo: Riesgo
  medida: Medida
  /** Si la zona entra en el plan ejecutado */
  enPlan: boolean
  scoreDespues: number
  nivelDespues: Nivel
}

export interface Zona extends Decision {
  /** Clave y nombre de la zona: la zona de amenaza (sample del reto) o el barrio (datos de Barranquilla) */
  barrio: string
  localidad: string
  n: number
  expuestos: number
  personas: number
  personasExpuestas: number
  amenazaDominante: Amenaza
  A: number
  Vf: number
  Vs: number
  informal: number
  scoreMedio: number
  niveles: Record<Nivel, number>
  /** Σ (riesgo/100 × personas): personas-equivalentes en riesgo, criterio de prioridad */
  personasRiesgo: number
  orden: number
  costo: number
  enPlan: boolean
  scoreMedioDespues: number
  nivelesDespues: Record<Nivel, number>
  reubicados: number
  /** Inmuebles críticos atendidos con mitigación puntual dentro de una zona de vigilar/comunicar */
  puntuales: number
  /** Reducción de personas-riesgo por cada 1.000 millones invertidos */
  eficiencia: number
  /** Manzanas que no caen dentro del polígono oficial de ningún barrio y se asignaron al más cercano (trazabilidad) */
  fueraDeBarrio: number
  /** Personas de esas manzanas */
  personasFueraDeBarrio: number
  /** Construcciones de 2026 en la zona y cuántas no tienen visita técnica (sample del reto) */
  nuevas: number
  nuevasSinVisita: number
  /** Inmuebles por medida asignada (grupos de inmuebles dentro de la zona) */
  grupos: Record<Medida, number>
  vulnerablesCriticos: Vulnerables
}

/** Personas especialmente vulnerables (solo con datos por hogar, como el sample del reto). */
export interface Vulnerables {
  menores_5: number
  adultos_mayores: number
  discapacidad: number
}

/**
 * Costeo opcional del plan (millones de COP). Sin él se usa COSTO_UNITARIO por hogar.
 * - inmueble: costo de aplicar la medida a un inmueble.
 * - zona: costo colectivo de la obra de la zona (se suma una vez si la zona mitiga o reubica).
 */
export interface Costeo {
  inmueble: (i: Inmueble, medida: Medida, medidaZona: Medida) => number
  zona?: (clave: string, medida: Medida, tipo: Amenaza, items: Inmueble[]) => number
}

export interface ResultadoPlan {
  inmuebles: InmuebleEvaluado[]
  zonas: Zona[]
  totales: {
    inmuebles: number
    expuestos: number
    nivelesAntes: Record<Nivel, number>
    nivelesDespues: Record<Nivel, number>
    criticosAntes: number
    criticosQueBajan: number
    criticosDespues: number
    /** Personas que viven en los inmuebles (o manzanas) críticos antes del plan */
    personasCriticasAntes: number
    /** Personas de los críticos que bajan de nivel con el plan */
    personasQueBajan: number
    costoPlan: number
    zonasEnPlan: number
    personasRiesgoAntes: number
    personasRiesgoDespues: number
    /** Personas por nivel de riesgo antes y después */
    personasNivelAntes: Record<Nivel, number>
    personasNivelDespues: Record<Nivel, number>
    /** Niños menores de 5, adultos mayores y personas con discapacidad en riesgo crítico, antes y en los críticos que bajan */
    vulnerablesCriticos: Vulnerables
    vulnerablesQueBajan: Vulnerables
  }
}

const vacios = (): Record<Nivel, number> => ({ bajo: 0, medio: 0, alto: 0, critico: 0 })
const sumaVulnerables = (xs: { inmueble: Inmueble }[]): Vulnerables => ({
  menores_5: xs.reduce((a, e) => a + (e.inmueble.reto?.menores_5 ?? 0), 0),
  adultos_mayores: xs.reduce((a, e) => a + (e.inmueble.reto?.adultos_mayores ?? 0), 0),
  discapacidad: xs.reduce((a, e) => a + (e.inmueble.reto?.discapacidad ?? 0), 0),
})
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export interface OpcionesPlan {
  pesos: Pesos
  /** Presupuesto en millones de COP; Infinity = todas las zonas */
  presupuesto: number
  amenazas?: Set<Amenaza>
  /** Multiplicadores climáticos por amenaza (NASA POWER según fecha). Sin valor = sin ajuste. */
  clima?: AjusteClima
  /**
   * 'absoluta' (por defecto): vulnerabilidad 0-1 tal cual.
   * 'relativa': percentil frente al resto de la ciudad (recomendada con datos agregados por manzana).
   */
  vulnerabilidad?: 'absoluta' | 'relativa'
  costeo?: Costeo
}

/** Vigilar sin casos críticos puntuales es monitoreo comunitario: no consume presupuesto ni entra al plan. */
/** Localidad donde vive la mayoría de la gente de la zona (un barrio puede cruzar el límite entre dos localidades). */
const localidadPrincipal = (items: { inmueble: Inmueble }[]) => {
  const personas = new Map<string, number>()
  for (const e of items) personas.set(e.inmueble.localidad, (personas.get(e.inmueble.localidad) ?? 0) + e.inmueble.personas + 1e-6)
  return [...personas].sort((a, b) => b[1] - a[1])[0][0]
}

/** El barrio se asignó por cercanía (la manzana no cae dentro de ningún polígono de barrio). */
const porCercania = (f?: string) => !!f && (f.endsWith('-cercano') || f === 'OSM-place-nodo')

export const soloMonitoreo = (z: Pick<Zona, 'medida' | 'puntuales'>) => z.medida === 'vigilar' && z.puntuales === 0

export function evaluar(data: Inmueble[], opts: OpcionesPlan): ResultadoPlan {
  const filtrados = opts.amenazas
    ? data.filter((i) => i.amenaza_tipo === 'ninguna' || opts.amenazas!.has(i.amenaza_tipo))
    : data

  // 1. Riesgo por inmueble
  // La normalización usa toda la ciudad (no solo las amenazas filtradas) para que el percentil no cambie al filtrar
  const norm = opts.vulnerabilidad === 'relativa' ? normalizadorRelativo(data) : undefined
  const base = filtrados.map((i) => ({ inmueble: i, riesgo: calcularRiesgo(i, opts.pesos, opts.clima, norm) }))

  // 2. Agregar por zona (barrio)
  const porBarrio = new Map<string, typeof base>()
  for (const e of base) {
    const k = claveZona(e.inmueble)
    if (!porBarrio.has(k)) porBarrio.set(k, [])
    porBarrio.get(k)!.push(e)
  }

  const zonas: Zona[] = []
  for (const [barrio, items] of porBarrio) {
    const exp = items.filter((e) => e.inmueble.amenaza_tipo !== 'ninguna')
    const conteo = new Map<Amenaza, number>()
    for (const e of exp) conteo.set(e.inmueble.amenaza_tipo, (conteo.get(e.inmueble.amenaza_tipo) ?? 0) + e.riesgo.score)
    let amenazaDominante: Amenaza = 'ninguna'
    let max = -1
    for (const [t, v] of conteo) if (v > max) ((max = v), (amenazaDominante = t))

    const niveles = vacios()
    for (const e of items) niveles[e.riesgo.nivel]++
    const A = mean(exp.map((e) => e.riesgo.A))
    const Vf = mean(exp.map((e) => e.riesgo.Vf))
    const Vs = mean(exp.map((e) => e.riesgo.Vs))
    const informal = mean(exp.map((e) => (e.inmueble.informal ? 1 : 0)))
    const inund = exp.filter((e) => e.inmueble.amenaza_tipo === 'inundacion')
    const decision = decidirMedida({
      canalizado: inund.length ? inund.filter((e) => e.inmueble.arroyo === 'canalizado').length / inund.length : 0,
      sinCanalizar: inund.length ? inund.filter((e) => e.inmueble.arroyo === 'sin canalizar').length / inund.length : 0,
      amenazaDominante,
      A,
      Vf,
      Vs,
      informal,
      fraccionCritica: exp.length ? niveles.critico / exp.length : 0,
      pesoFisica: opts.pesos.fisica,
    })
    zonas.push({
      ...decision,
      barrio,
      localidad: localidadPrincipal(items),
      n: items.length,
      expuestos: exp.length,
      personas: items.reduce((a, e) => a + e.inmueble.personas, 0),
      personasExpuestas: exp.reduce((a, e) => a + e.inmueble.personas, 0),
      fueraDeBarrio: items.filter((e) => porCercania(e.inmueble.fuentes?.barrio)).length,
      personasFueraDeBarrio: items.filter((e) => porCercania(e.inmueble.fuentes?.barrio)).reduce((a, e) => a + e.inmueble.personas, 0),
      amenazaDominante,
      A,
      Vf,
      Vs,
      informal,
      scoreMedio: mean(items.map((e) => e.riesgo.score)),
      niveles,
      personasRiesgo: items.reduce((a, e) => a + (e.riesgo.score / 100) * e.inmueble.personas, 0),
      orden: 0,
      costo: 0,
      enPlan: false,
      scoreMedioDespues: 0,
      nivelesDespues: vacios(),
      reubicados: 0,
      puntuales: 0,
      eficiencia: 0,
      grupos: { reubicar: 0, mitigar: 0, comunicar: 0, vigilar: 0 },
      nuevas: items.filter((e) => e.inmueble.reto?.construccion_nueva).length,
      nuevasSinVisita: items.filter((e) => e.inmueble.reto?.construccion_nueva && !e.inmueble.reto.ultima_visita).length,
      vulnerablesCriticos: sumaVulnerables(items.filter((e) => e.riesgo.nivel === 'critico')),
    })
  }

  // 3. Prioridad: más personas-equivalentes en riesgo primero
  zonas.sort((a, b) => b.personasRiesgo - a.personasRiesgo)
  zonas.forEach((z, k) => (z.orden = k + 1))
  const zonaDe = new Map(zonas.map((z) => [z.barrio, z]))

  // 4. Medida por inmueble y costo por zona
  const medidaInmueble = (e: (typeof base)[number], z: Zona): Medida => {
    if (e.inmueble.amenaza_tipo === 'ninguna') return 'vigilar'
    if (z.medida === 'reubicar') {
      const reubicable = e.riesgo.nivel === 'critico' && (e.inmueble.informal || e.riesgo.A >= 0.8)
      return reubicable ? 'reubicar' : 'mitigar'
    }
    // Un crítico no se deja solo en vigilancia o comunicación: recibe mitigación puntual
    if ((z.medida === 'vigilar' || z.medida === 'comunicar') && e.riesgo.nivel === 'critico') return 'mitigar'
    return z.medida
  }
  const medidas = base.map((e) => medidaInmueble(e, zonaDe.get(claveZona(e.inmueble))!))
  base.forEach((e, k) => {
    const z = zonaDe.get(claveZona(e.inmueble))!
    z.costo += opts.costeo ? opts.costeo.inmueble(e.inmueble, medidas[k], z.medida) : COSTO_UNITARIO[medidas[k]] * Math.max(1, e.inmueble.hogares)
    z.grupos[medidas[k]]++
    if (medidas[k] === 'reubicar') z.reubicados += Math.max(1, e.inmueble.hogares)
    if (medidas[k] === 'mitigar' && (z.medida === 'vigilar' || z.medida === 'comunicar')) z.puntuales++
  })

  if (opts.costeo?.zona) {
    const porClave = new Map<string, Inmueble[]>()
    for (const e of base) {
      const k = claveZona(e.inmueble)
      if (!porClave.has(k)) porClave.set(k, [])
      porClave.get(k)!.push(e.inmueble)
    }
    for (const z of zonas) if (z.medida === 'mitigar' || z.medida === 'reubicar') z.costo += opts.costeo.zona(z.barrio, z.medida, z.amenazaDominante, porClave.get(z.barrio) ?? [])
  }

  // Casos borde: la razón dice lo que realmente se hará en la zona
  for (const z of zonas) {
    if (z.nuevas > 0)
      z.razon += ` Control de la ocupación: hay ${z.nuevas === 1 ? 'una construcción nueva' : `${z.nuevas} construcciones nuevas`} de 2026 en la zona${z.nuevasSinVisita ? ` (${z.nuevasSinVisita} sin visita técnica)` : ''}; se visitan y se frena que la zona siga creciendo.`
    if (z.medida === 'reubicar' && z.reubicados === 0)
      z.razon += ' Hoy ningún caso cumple el criterio de reubicación (crítico e informal o en amenaza muy alta), así que se protege toda la zona con obras.'
    if (z.puntuales > 0)
      z.razon += ` Además, ${z.puntuales === 1 ? 'el caso crítico recibe' : `los ${z.puntuales} casos críticos reciben`} mitigación puntual, para que ninguno quede solo vigilado.`
  }

  // 5. Se financian zonas en orden ESTRICTO de prioridad hasta que la siguiente no alcance.
  //    No se salta a zonas menos prioritarias más baratas: así más presupuesto nunca da peor resultado
  //    y el orden de intervención se respeta. (Vigilar no consume presupuesto del plan.)
  let gastado = 0
  for (const z of zonas) {
    if (soloMonitoreo(z)) continue
    if (gastado + z.costo > opts.presupuesto) break
    z.enPlan = true
    gastado += z.costo
  }

  // 6. Riesgo después
  const inmuebles: InmuebleEvaluado[] = base.map((e, k) => {
    const z = zonaDe.get(claveZona(e.inmueble))!
    const medida = medidas[k]
    const f = z.enPlan ? aplicarMedida(e.riesgo, medida, e.inmueble.amenaza_tipo) : e.riesgo
    const scoreDespues = z.enPlan ? scoreDe(f, opts.pesos) : e.riesgo.score
    return { ...e, medida, enPlan: z.enPlan, scoreDespues, nivelDespues: nivelDe(scoreDespues) }
  })

  const porZona = new Map<string, InmuebleEvaluado[]>()
  for (const e of inmuebles) {
    if (!porZona.has(claveZona(e.inmueble))) porZona.set(claveZona(e.inmueble), [])
    porZona.get(claveZona(e.inmueble))!.push(e)
  }
  for (const z of zonas) {
    const items = porZona.get(z.barrio)!
    z.scoreMedioDespues = mean(items.map((e) => e.scoreDespues))
    for (const e of items) z.nivelesDespues[e.nivelDespues]++
    const prSiSeEjecuta = items.reduce((a, e) => {
      const f = aplicarMedida(e.riesgo, e.medida, e.inmueble.amenaza_tipo)
      return a + (scoreDe(f, opts.pesos) / 100) * e.inmueble.personas
    }, 0)
    z.eficiencia = z.costo > 0 ? ((z.personasRiesgo - prSiSeEjecuta) / z.costo) * 1000 : 0
  }

  const nivelesAntes = vacios()
  const nivelesDespues = vacios()
  for (const e of inmuebles) {
    nivelesAntes[e.riesgo.nivel]++
    nivelesDespues[e.nivelDespues]++
  }
  const criticosAntes = nivelesAntes.critico
  const bajan = inmuebles.filter((e) => e.riesgo.nivel === 'critico' && e.nivelDespues !== 'critico')
  const criticosQueBajan = bajan.length
  const sumaPersonas = (xs: InmuebleEvaluado[]) => xs.reduce((a, e) => a + e.inmueble.personas, 0)
  const porNivel = (xs: InmuebleEvaluado[], f: (e: InmuebleEvaluado) => Nivel) => {
    const out = vacios()
    for (const e of xs) out[f(e)] += e.inmueble.personas
    return out
  }

  return {
    inmuebles,
    zonas,
    totales: {
      inmuebles: inmuebles.length,
      expuestos: inmuebles.filter((e) => e.inmueble.amenaza_tipo !== 'ninguna').length,
      nivelesAntes,
      nivelesDespues,
      criticosAntes,
      criticosQueBajan,
      criticosDespues: nivelesDespues.critico,
      personasCriticasAntes: sumaPersonas(inmuebles.filter((e) => e.riesgo.nivel === 'critico')),
      personasQueBajan: sumaPersonas(bajan),
      costoPlan: gastado,
      zonasEnPlan: zonas.filter((z) => z.enPlan).length,
      personasRiesgoAntes: zonas.reduce((a, z) => a + z.personasRiesgo, 0),
      personasRiesgoDespues: inmuebles.reduce((a, e) => a + (e.scoreDespues / 100) * e.inmueble.personas, 0),
      personasNivelAntes: porNivel(inmuebles, (e) => e.riesgo.nivel),
      personasNivelDespues: porNivel(inmuebles, (e) => e.nivelDespues),
      vulnerablesCriticos: sumaVulnerables(inmuebles.filter((e) => e.riesgo.nivel === 'critico')),
      vulnerablesQueBajan: sumaVulnerables(bajan),
    },
  }
}

export { NIVELES }

/**
 * Posición de cada inmueble en la priorización: más riesgo primero; a igual riesgo, más personas
 * y luego más personas vulnerables (menores de 5, adultos mayores, discapacidad).
 */
export function posiciones(inmuebles: InmuebleEvaluado[]): Map<string, number> {
  const vuln = (e: InmuebleEvaluado) => (e.inmueble.reto ? e.inmueble.reto.menores_5 + e.inmueble.reto.adultos_mayores + e.inmueble.reto.discapacidad : 0)
  const orden = [...inmuebles].sort((a, b) => b.riesgo.score - a.riesgo.score || b.inmueble.personas - a.inmueble.personas || vuln(b) - vuln(a) || a.inmueble.id.localeCompare(b.inmueble.id))
  return new Map(orden.map((e, k) => [e.inmueble.id, k + 1]))
}

/** Variables que más subieron el puntaje (aporte ponderado a la vulnerabilidad), de mayor a menor. */
export function principalesFactores(e: InmuebleEvaluado, pesoFisica: number, n = 3): string[] {
  const r = e.riesgo
  const items: [string, number][] = [
    ...Object.entries(r.detalle.fisica).map(([k, v]) => [k, v * pesoFisica] as [string, number]),
    ...Object.entries(r.detalle.social).map(([k, v]) => [k, v * (1 - pesoFisica)] as [string, number]),
  ]
  return items
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k)
}
