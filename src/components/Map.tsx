import { useEffect, useRef, useState } from 'react'
import {
  LngLatBounds,
  Map as MLMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapGeoJSONFeature,
  type MapMouseEvent,
} from 'maplibre-gl'
import type { ExpressionSpecification, FilterSpecification } from '@maplibre/maplibre-gl-style-spec'
import type { FeatureCollection, Geometry, Position } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
// El worker de MapLibre 6 se resuelve con una URL relativa que el build de Vite no copia:
// lo importamos como asset para que exista en dist/ (si no, el mapa no carga en Vercel).
import { plural } from './plural'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
setWorkerUrl(workerUrl)
import { AMENAZA_LABEL, claveZona, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_COLOR, NIVEL_LABEL, type Amenaza, type Medida, type Nivel } from '../data/schema'
import type { InmuebleEvaluado, Zona } from '../model/prioritize'
import { nivelDe } from '../model/risk'
import { TIPO_REPORTE_LABEL, type Reporte } from '../data/reportes'
import { COLOR_AMENAZA, registrarIconos } from './iconos'

interface Props {
  inmuebles: InmuebleEvaluado[]
  zonas: Zona[]
  despues: boolean
  zonaSel: string | null
  inmuebleSel: string | null
  onSelect: (barrio: string, id: string | null) => void
  /** Polígonos de barrios (opcional): pinta toda la ciudad, también los barrios sin datos */
  barrios?: FeatureCollection | null
  /** Barrios en alerta temprana (contorno rojo/naranja) */
  alerta?: { barrio: string; nivel: 'naranja' | 'roja' }[]
  reportes?: Reporte[]
  /** Modo reporte: el clic en el mapa marca la ubicación del reporte */
  modoReporte?: boolean
  onReportar?: (lon: number, lat: number) => void
  /** Qué colorea los puntos: el nivel de riesgo, el tipo de amenaza o la medida de su zona */
  vista?: VistaMapa
  /** Vista 3D: cada barrio se levanta según sus personas en riesgo */
  tresD?: boolean
  /** Capas propias de Barranquilla (POT, arroyos del Distrito, arroyos OSM). Se apagan con el sample del reto. */
  capasCiudad?: boolean
  /** Zonas de amenaza del sample (polígonos alta/media y cauces) */
  amenaza?: FeatureCollection | null
  /** Consulta pública: sin puntos por inmueble, solo las zonas agregadas */
  publico?: boolean
  /** Cambia al cambiar de conjunto de datos: vuelve a encuadrar el mapa */
  datasetId?: string
  /** Tema visual del mapa: claro (Positron) u oscuro (Dark Matter) */
  tema?: 'claro' | 'oscuro'
  /** Incrementar para volver a centrar el mapa en los datos */
  centrarTick?: number
  /** Modo de visualización de zonas del sample: 'hex' (malla hexagonal detallada), 'puntos' (solo puntos) o 'zonas' (manchas y cauces) */
  modoReto?: 'hex' | 'puntos' | 'zonas'
}

export type ModoRetoMapa = 'hex' | 'puntos' | 'zonas'

/** Límites geográficos estrictos de Barranquilla para aislar el mapa en el área de estudio. */
const LIMITE_BARRANQUILLA: [[number, number], [number, number]] = [
  [-74.9, 10.89],
  [-74.71, 11.09],
]

export type VistaMapa = 'riesgo' | 'amenaza' | 'medida'

/** Altura máxima de las columnas 3D (m): la zona con más personas en riesgo llega a esta altura. */
const ALTURA_MAX = 2600

const ESTILO_OSCURO = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
const ESTILO_CLARO = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json'
const TRANSICION = { duration: 900, delay: 0 }
// El radio crece con las personas del punto (propiedad r, relativa a la mediana de la ciudad)
const RADIO: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 11, ['*', 1.6, ['get', 'r']], 14, ['*', 4.5, ['get', 'r']], 17, ['*', 10, ['get', 'r']]]
const RADIO_HALO: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 11, ['+', 2.5, ['*', 2.2, ['get', 'r']]], 14, ['+', 3.5, ['*', 5, ['get', 'r']]], 17, ['+', 4, ['*', 10, ['get', 'r']]]]
const VACIO: FeatureCollection = { type: 'FeatureCollection', features: [] }
const COLOR_SIN = '#64748b'

// Caché en memoria para capas estáticas grandes (evita re-descargar al cambiar tema o abrir /consulta)
const CACHE_GEO = new Map<string, Promise<FeatureCollection>>()
function cargarGeoCache(url: string): Promise<FeatureCollection> {
  let p = CACHE_GEO.get(url)
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.json() : VACIO))
      .catch(() => VACIO)
    CACHE_GEO.set(url, p)
  }
  return p
}
/** Peso de cada inmueble en el calor de riesgo: el puntaje al cuadrado, para que pesen más los críticos. */
const PESO_CALOR = (prop: 'score' | 'scoreD'): ExpressionSpecification => ['^', ['/', ['get', prop], 100], 2]

/**
 * Suaviza un anillo con el algoritmo de Chaikin. Las zonas del sample son rectángulos a lo largo del
 * cauce y octágonos en ladera: con las esquinas redondeadas se leen como manchas de afectación y no
 * como líneas. Solo cambia el dibujo; el modelo usa la geometría original.
 */
function chaikin(anillo: Position[], vueltas = 3): Position[] {
  let p = anillo.slice(0, -1)
  for (let v = 0; v < vueltas; v++) {
    const q: Position[] = []
    for (let i = 0; i < p.length; i++) {
      const a = p[i]
      const b = p[(i + 1) % p.length]
      q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]])
    }
    p = q
  }
  return [...p, p[0]]
}

const suavizar = (fc: FeatureCollection): FeatureCollection => ({
  ...fc,
  features: fc.features.map((f) => (f.geometry?.type === 'Polygon' ? { ...f, geometry: { ...f.geometry, coordinates: f.geometry.coordinates.map((r) => chaikin(r)) } } : f)),
})

/** Zonas del sample con el nivel de riesgo (antes y después) de su zona, para colorear la mancha por riesgo. */
function amenazaConNivel(amenaza: FeatureCollection, barrios: FeatureCollection): FeatureCollection {
  const nivel = new Map<string, { a: unknown; d: unknown }>()
  for (const f of barrios.features) nivel.set(String(f.properties?.barrio ?? '').split(' ')[0], { a: f.properties?.nivelA, d: f.properties?.nivelD })
  return suavizar({
    ...amenaza,
    features: amenaza.features.map((f) => {
      const n = nivel.get(String(f.properties?.id_zona ?? ''))
      return { ...f, properties: { ...f.properties, nivelA: n?.a ?? 'sin', nivelD: n?.d ?? 'sin' } }
    }),
  })
}

const colorBarrio = (prop: 'nivelA' | 'nivelD'): ExpressionSpecification => [
  'match',
  ['get', prop],
  'critico',
  NIVEL_COLOR.critico,
  'alto',
  NIVEL_COLOR.alto,
  'medio',
  NIVEL_COLOR.medio,
  'bajo',
  NIVEL_COLOR.bajo,
  COLOR_SIN,
]

const colorPorNivel = (prop: 'antes' | 'despues'): ExpressionSpecification => [
  'match',
  ['get', prop],
  'critico',
  NIVEL_COLOR.critico,
  'alto',
  NIVEL_COLOR.alto,
  'medio',
  NIVEL_COLOR.medio,
  // Las manzanas de riesgo bajo quedan semitransparentes para que resalten los focos
  'rgba(45, 212, 167, 0.5)',
]

/** Radio según nivel: los críticos y altos un poco más grandes que los bajos. */
const radioNivel = (prop: 'antes' | 'despues'): ExpressionSpecification => {
  const f: ExpressionSpecification = ['match', ['get', prop], 'critico', 1.15, 'alto', 1.05, 'medio', 0.95, 0.8]
  // MapLibre exige el zoom en el interpolate de primer nivel
  return ['interpolate', ['linear'], ['zoom'], 11, ['*', f, 1.6, ['get', 'r']], 14, ['*', f, 4.5, ['get', 'r']], 17, ['*', f, 10, ['get', 'r']]]
}

const colorAmenaza: ExpressionSpecification = [
  'match',
  ['get', 'amenaza'],
  'inundacion',
  COLOR_AMENAZA.inundacion,
  'deslizamiento',
  COLOR_AMENAZA.deslizamiento,
  'incendio',
  COLOR_AMENAZA.incendio,
  COLOR_AMENAZA.ninguna,
]
const colorMedida: ExpressionSpecification = [
  'match',
  ['get', 'medida'],
  'reubicar',
  MEDIDA_COLOR.reubicar,
  'mitigar',
  MEDIDA_COLOR.mitigar,
  'comunicar',
  MEDIDA_COLOR.comunicar,
  MEDIDA_COLOR.vigilar,
]
const colorPunto = (vista: VistaMapa, estado: 'antes' | 'despues'): ExpressionSpecification =>
  vista === 'amenaza' ? colorAmenaza : vista === 'medida' ? colorMedida : colorPorNivel(estado)

/**
 * Ola de «Ejecutar plan»: cada zona cambia de color en el orden de prioridad del plan (la #1 primero).
 * T es el tiempo de la animación en segundos; cada figura avanza su propio progreso 0→1 según su `orden`.
 */
const OLA_PASO = 0.45
const OLA_DUR = 0.7
const progresoOla = (T: number): ExpressionSpecification => [
  'min',
  1,
  ['max', 0, ['/', ['-', T, ['*', ['-', ['max', ['coalesce', ['get', 'orden'], 1], 1], 1], OLA_PASO]], OLA_DUR]],
]
const colorOla = (T: number): ExpressionSpecification => ['interpolate-lab', ['linear'], progresoOla(T), 0, colorBarrio('nivelA'), 1, colorBarrio('nivelD')]
/** Capas de áreas que cambian de color con la ola, y la propiedad de color de cada una */
const CAPAS_OLA: [string, 'fill-color' | 'line-color'][] = [
  ['hex-fill', 'fill-color'],
  ['barrios-fill', 'fill-color'],
  ['reto-media', 'fill-color'],
  ['reto-alta', 'fill-color'],
  ['reto-borde', 'line-color'],
  ['reto-halo', 'line-color'],
]
/** Agua que corre por los cauces: secuencia de guiones que se desplaza (técnica de los ejemplos de MapLibre) */
const FLUJO: number[][] = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5],
]

/** Altura de la columna 3D: mezcla antes (t=0) y después (t=1) para animar «Ejecutar plan». */
const altura3D = (t: number): ExpressionSpecification => ['+', ['*', 1 - t, ['get', 'hA']], ['*', t, ['get', 'hD']]]

const EXPUESTO: FilterSpecification = ['==', ['get', 'expuesto'], 1]
const BAJARON: FilterSpecification = ['all', EXPUESTO, ['==', ['get', 'antes'], 'critico'], ['!=', ['get', 'despues'], 'critico']]

function mediana(v: number[]) {
  if (!v.length) return 1
  const o = [...v].sort((a, b) => a - b)
  return o[Math.floor(o.length / 2)] || 1
}

function aGeoJSON(items: InmuebleEvaluado[]): FeatureCollection {
  const med = mediana(items.map((e) => e.inmueble.personas))
  return {
    type: 'FeatureCollection',
    features: items.map((e) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [e.inmueble.lon, e.inmueble.lat] },
      properties: {
        id: e.inmueble.id,
        barrio: claveZona(e.inmueble),
        nombre: e.inmueble.barrio,
        amenaza: e.inmueble.amenaza_tipo,
        medida: e.medida,
        enPlan: e.enPlan ? 1 : 0,
        antes: e.riesgo.nivel,
        despues: e.nivelDespues,
        score: Math.round(e.riesgo.score),
        scoreD: Math.round(e.scoreDespues),
        personas: e.inmueble.personas,
        pot: e.inmueble.riesgo_pot ?? '',
        r: Math.max(0.7, Math.min(1.5, Math.sqrt(e.inmueble.personas / med))),
        expuesto: e.inmueble.amenaza_tipo !== 'ninguna' ? 1 : 0,
      },
    })),
  }
}

function etiquetas(zonas: Zona[], items: InmuebleEvaluado[]): FeatureCollection {
  // pa, pd: personas-equivalentes en riesgo antes y después (para el rótulo «−X %» del plan)
  const acc = new Map<string, { lon: number; lat: number; n: number; pa: number; pd: number }>()
  for (const e of items) {
    const a = acc.get(claveZona(e.inmueble)) ?? { lon: 0, lat: 0, n: 0, pa: 0, pd: 0 }
    a.lon += e.inmueble.lon
    a.lat += e.inmueble.lat
    a.n++
    a.pa += (e.riesgo.score / 100) * e.inmueble.personas
    a.pd += (e.scoreDespues / 100) * e.inmueble.personas
    acc.set(claveZona(e.inmueble), a)
  }
  return {
    type: 'FeatureCollection',
    features: zonas
      .filter((z) => acc.has(z.barrio))
      .map((z) => {
        const a = acc.get(z.barrio)!
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [a.lon / a.n, a.lat / a.n] },
          properties: {
            barrio: z.barrio,
            label: /^Z[A-Z]-\d+\s/.test(z.barrio) ? `#${z.orden} ${z.barrio.split(' ')[0]}` : `${z.orden}. ${z.barrio}`,
            orden: z.orden,
            enPlan: z.enPlan ? 1 : 0,
            icono: `zona-${z.medida}-${z.amenazaDominante}`,
            baja: z.enPlan && a.pa > 0 ? Math.round((1 - a.pd / a.pa) * 100) : 0,
          },
        }
      }),
  }
}

/**
 * Une los polígonos de barrio con el resultado del plan.
 * nivelA / nivelD: nivel del riesgo promedio de las manzanas expuestas, antes y después.
 * 'sin' = barrio con datos pero sin amenaza registrada; 'nodata' = barrio sin datos.
 */
function barriosConRiesgo(barrios: FeatureCollection | null | undefined, zonas: Zona[], items: InmuebleEvaluado[]): FeatureCollection {
  if (!barrios) return VACIO
  // a, d: suma del puntaje; pa, pd: personas-equivalentes en riesgo (Σ riesgo/100 × personas), antes y después
  const acc = new Map<string, { a: number; d: number; n: number; pa: number; pd: number }>()
  for (const e of items) {
    if (e.inmueble.amenaza_tipo === 'ninguna') continue
    const x = acc.get(claveZona(e.inmueble)) ?? { a: 0, d: 0, n: 0, pa: 0, pd: 0 }
    x.a += e.riesgo.score
    x.d += e.scoreDespues
    x.pa += (e.riesgo.score / 100) * e.inmueble.personas
    x.pd += (e.scoreDespues / 100) * e.inmueble.personas
    x.n++
    acc.set(claveZona(e.inmueble), x)
  }
  const maxPR = Math.max(1, ...[...acc.values()].map((x) => x.pa))
  const zonaDe = new Map(zonas.map((z) => [z.barrio, z]))
  return {
    type: 'FeatureCollection',
    features: barrios.features.map((f) => {
      const barrio = String(f.properties?.barrio ?? '')
      const z = zonaDe.get(barrio)
      const x = acc.get(barrio)
      const nivelA = !z ? 'nodata' : x ? nivelDe(x.a / x.n) : 'sin'
      const nivelD = !z ? 'nodata' : x ? nivelDe(x.d / x.n) : 'sin'
      return {
        ...f,
        properties: {
          barrio,
          localidad: f.properties?.localidad ?? '',
          nivelA,
          nivelD,
          scoreA: x ? Math.round(x.a / x.n) : 0,
          scoreD: x ? Math.round(x.d / x.n) : 0,
          orden: z?.orden ?? 0,
          enPlan: z?.enPlan ? 1 : 0,
          medida: z?.medida ?? '',
          criticos: z?.niveles.critico ?? 0,
          criticosD: z?.nivelesDespues.critico ?? 0,
          puntos: z?.n ?? 0,
          personasRiesgo: x ? Math.round(x.pa) : 0,
          personasRiesgoD: x ? Math.round(x.pd) : 0,
          hA: x ? (x.pa / maxPR) * ALTURA_MAX : 0,
          hD: x ? (x.pd / maxPR) * ALTURA_MAX : 0,
        },
      }
    }),
  }
}

function htmlBarrio(p: Record<string, unknown>, despues: boolean): string {
  const head = `<div class="tt-head"><b>${esc(String(p.barrio))}</b><span>${esc(String(p.localidad ?? ''))}</span></div>`
  if (p.nivelA === 'nodata') return `<div class="tt">${head}<div class="tt-sub">Sin datos del censo para este barrio</div></div>`
  if (p.nivelA === 'sin')
    return `<div class="tt">${head}<div class="tt-sub">Sin amenaza registrada · ${p.puntos} manzanas · prioridad #${p.orden}</div></div>`
  const n = (despues ? p.nivelD : p.nivelA) as Nivel
  const s = despues ? p.scoreD : p.scoreA
  const crit = despues ? p.criticosD : p.criticos
  return `<div class="tt">${head}
    <div class="tt-row"><span class="tt-chip" style="background:${NIVEL_COLOR[n]}">Riesgo promedio ${s} · ${NIVEL_LABEL[n]}</span></div>
    <div class="tt-sub">Prioridad #${p.orden} · ${MEDIDA_LABEL[p.medida as Medida]}${p.enPlan === 1 ? ' (en el plan)' : ''} · ${plural(Number(crit), 'crítico')}</div>
    <div class="tt-sub">${Number(despues ? p.personasRiesgoD : p.personasRiesgo).toLocaleString('es-CO')} personas-equivalentes en riesgo</div>
  </div>`
}

/**
 * Agrupa los inmuebles en una malla hexagonal detallada (~115 m por celda) para visualizar
 * exactamente dónde están las zonas afectadas sin líneas artificiales ni nubes borrosas.
 * Cumple Ley 1581: cada celda muestra solo cifras agregadas (nunca identifica una vivienda).
 */
function mallaHexagonal(items: InmuebleEvaluado[], zonas: Zona[] = []): FeatureCollection {
  const ordenZona = new Map(zonas.map((z) => [z.barrio, z.orden]))
  const R = 0.00105
  const cosLat = Math.cos((10.97 * Math.PI) / 180)
  const sqrt3 = Math.sqrt(3)
  const celdas = new Map<
    string,
    { q: number; r: number; n: number; personas: number; critA: number; critD: number; sumA: number; sumD: number; zonas: Map<string, number> }
  >()

  for (const e of items) {
    if (e.inmueble.amenaza_tipo === 'ninguna') continue
    const x = (e.inmueble.lon * cosLat) / R
    const y = e.inmueble.lat / R
    const qf = (sqrt3 / 3) * x - (1 / 3) * y
    const rf = (2 / 3) * y
    const sf = -qf - rf
    let q = Math.round(qf)
    let r = Math.round(rf)
    const s = Math.round(sf)
    const dq = Math.abs(q - qf)
    const dr = Math.abs(r - rf)
    const ds = Math.abs(s - sf)
    if (dq > dr && dq > ds) q = -r - s
    else if (dr > ds) r = -q - s

    const key = `${q},${r}`
    let c = celdas.get(key)
    if (!c) {
      c = { q, r, n: 0, personas: 0, critA: 0, critD: 0, sumA: 0, sumD: 0, zonas: new Map() }
      celdas.set(key, c)
    }
    c.n++
    c.personas += e.inmueble.personas
    if (e.riesgo.nivel === 'critico') c.critA++
    if (e.nivelDespues === 'critico') c.critD++
    c.sumA += e.riesgo.score
    c.sumD += e.scoreDespues
    const z = claveZona(e.inmueble)
    c.zonas.set(z, (c.zonas.get(z) ?? 0) + 1)
  }

  return {
    type: 'FeatureCollection',
    features: [...celdas.values()].map((c) => {
      const cx = R * sqrt3 * (c.q + c.r / 2)
      const cy = R * 1.5 * c.r
      const ring: [number, number][] = []
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 180) * (60 * k - 30)
        ring.push([(cx + R * 0.94 * Math.cos(ang)) / cosLat, cy + R * 0.94 * Math.sin(ang)])
      }
      ring.push(ring[0])
      const barrio = [...c.zonas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
      const scoreA = Math.round(c.sumA / c.n)
      const scoreD = Math.round(c.sumD / c.n)
      const nivelA = c.critA > 0 ? 'critico' : nivelDe(scoreA)
      const nivelD = c.critD > 0 ? 'critico' : nivelDe(scoreD)
      return {
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [ring] },
        properties: { barrio, n: c.n, personas: c.personas, criticos: c.critA, criticosD: c.critD, scoreA, scoreD, nivelA, nivelD, orden: ordenZona.get(barrio) ?? 0 },
      }
    }),
  }
}

function htmlHex(p: Record<string, unknown>, despues: boolean): string {
  const n = (despues ? p.nivelD : p.nivelA) as Nivel
  const s = despues ? p.scoreD : p.scoreA
  const crit = Number(despues ? p.criticosD : p.criticos)
  return `<div class="tt">
    <div class="tt-head"><b>${esc(String(p.barrio))}</b><span>Celda ~115 m</span></div>
    <div class="tt-row"><span class="tt-chip" style="background:${NIVEL_COLOR[n]}">Riesgo ${s} · ${NIVEL_LABEL[n]}</span></div>
    <div class="tt-sub">${plural(Number(p.n), 'inmueble')} · ${Number(p.personas).toLocaleString('es-CO')} personas${crit > 0 ? ` · ${plural(crit, 'crítico')}` : ''}</div>
  </div>`
}

function aReportes(rs: Reporte[] = []): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: rs.map((r) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      properties: { id: r.id, barrio: r.barrio, clave: r.tipo, tipo: TIPO_REPORTE_LABEL[r.tipo], texto: r.texto, fecha: r.fecha.slice(0, 10) },
    })),
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

function htmlTooltip(p: Record<string, unknown>, despues: boolean): string {
  const antes = p.antes as Nivel
  const desp = p.despues as Nivel
  const chip = (n: Nivel, s: unknown) => `<span class="tt-chip" style="background:${NIVEL_COLOR[n]}">${s} · ${NIVEL_LABEL[n]}</span>`
  const cambio = despues && p.enPlan === 1 && p.scoreD !== p.score
  return `<div class="tt">
    <div class="tt-head"><b>${esc(String(p.nombre ?? p.barrio))}</b><span>${esc(String(p.id))}</span></div>
    <div class="tt-row">${chip(antes, p.score)}${cambio ? ` → ${chip(desp, p.scoreD)}` : ''}</div>
    <div class="tt-sub">${AMENAZA_LABEL[p.amenaza as Amenaza]} · ${p.personas} personas · ${MEDIDA_LABEL[p.medida as Medida]}</div>
    ${p.pot && p.pot !== 'ninguna' ? `<div class="tt-sub">Mapa oficial del Distrito: riesgo ${esc(String(p.pot))}</div>` : ''}
  </div>`
}

/**
 * Ajusta el mapa base de CARTO a la identidad del hackathon: fondo navy, agua azul,
 * arroyos y caños resaltados (contexto de la amenaza de inundación) y menos ruido de etiquetas.
 * Cada cambio va protegido: si CARTO renombra una capa, simplemente no se aplica.
 */
function tematizarBase(map: MLMap, claro: boolean) {
  const pintar = (id: string, prop: string, valor: unknown) => {
    if (map.getLayer(id)) map.setPaintProperty(id, prop as never, valor as never)
  }
  if (claro) {
    pintar('waterway', 'line-color', '#0284c7')
    pintar('waterway', 'line-opacity', 0.45)
    for (const l of map.getStyle().layers ?? []) {
      const id = l.id
      if (l.type === 'symbol' && /^(housenumber|poi_|roadname_minor|roadname_major|place_suburb|place_hamlet|watername_lake_pois)/.test(id))
        map.setLayoutProperty(id, 'visibility', 'none')
    }
    return
  }
  pintar('background', 'background-color', '#0a1524')
  for (const id of ['landcover', 'landuse', 'landuse_residential', 'park_national_park', 'park_nature_reserve']) pintar(id, 'fill-opacity', 0.35)
  pintar('water', 'fill-color', '#0d2742')
  pintar('water_shadow', 'fill-color', '#0b2139')
  pintar('waterway', 'line-color', '#38bdf8')
  pintar('waterway', 'line-opacity', 0.55)
  pintar('waterway', 'line-width', ['interpolate', ['linear'], ['zoom'], 10, 0.6, 14, 1.8, 17, 3.5])
  pintar('building', 'fill-color', '#122135')
  pintar('building-top', 'fill-color', '#16273d')
  for (const l of map.getStyle().layers ?? []) {
    const id = l.id
    if (l.type === 'line' && /^(road|bridge|tunnel)_.*_fill/.test(id)) pintar(id, 'line-color', '#1f324b')
    if (l.type === 'line' && /^(road|bridge|tunnel)_.*_case/.test(id)) pintar(id, 'line-color', '#0d1a2b')
    if (l.type === 'symbol' && /^(housenumber|poi_|roadname_minor|roadname_major|place_suburb|place_hamlet|watername_lake_pois)/.test(id)) map.setLayoutProperty(id, 'visibility', 'none')
    if (l.type === 'symbol' && /^(place_|watername_|waterway_label|roadname_)/.test(id)) {
      pintar(id, 'text-color', /^water/.test(id) ? '#5aa9d6' : '#8aa0b8')
      pintar(id, 'text-halo-color', '#08121f')
    }
  }
}

/** Caja del núcleo urbano (percentiles 3–97 de longitud y latitud): ignora barrios sueltos lejanos. */
function nucleo(items: InmuebleEvaluado[], p = 0.03): LngLatBounds {
  const b = new LngLatBounds()
  if (!items.length) return b
  const lon = items.map((e) => e.inmueble.lon).sort((x, y) => x - y)
  const lat = items.map((e) => e.inmueble.lat).sort((x, y) => x - y)
  const q = (v: number[], p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))]
  b.extend([q(lon, p), q(lat, p)])
  b.extend([q(lon, 1 - p), q(lat, 1 - p)])
  return b
}

/**
 * Margen real que tapan los controles flotantes: mide los botones de arriba y la leyenda abierta
 * de abajo (en el proyector la leyenda ocupa ~25 % del alto y tapaba la ladera sur).
 */
function margenesOcupados(map: MLMap) {
  const cont = map.getContainer()
  const r = cont.getBoundingClientRect()
  const H = r.height || 1
  let top = 16
  let bottom = 16
  const wrap = cont.closest('.map-wrap')
  if (wrap)
    for (const el of Array.from(wrap.children) as HTMLElement[]) {
      if (el.contains(cont) || el.classList.contains('panel')) continue
      const e = el.getBoundingClientRect()
      if (!e.height || !e.width) continue
      if (e.top - r.top < H / 2) top = Math.max(top, e.bottom - r.top + 12)
      else bottom = Math.max(bottom, r.bottom - e.top + 12)
    }
  // A los lados, aire para los rótulos de zona (en el celular «3. Villanueva» quedaba cortado en el borde)
  const lado = Math.min(90, r.width * 0.26)
  return { top: Math.min(top, H * 0.3), bottom: Math.min(bottom, H * 0.35), left: lado, right: lado }
}

/** Cámara inclinada sobre una caja: deja aire arriba (botones) y abajo (rótulos y leyenda). */
function encuadre3D(map: MLMap, b: LngLatBounds, duracion: number, acercar = 0.35) {
  const alto = map.getContainer().clientHeight
  const cam = map.cameraForBounds(b, { bearing: -20, padding: { top: Math.min(110, alto * 0.2), bottom: Math.min(90, alto * 0.16), left: 30, right: 30 } })
  map.easeTo({ ...cam, zoom: (cam?.zoom ?? map.getZoom()) + acercar, pitch: 55, bearing: -20, duration: duracion })
}

/** Caja de las manzanas de los barrios indicados. */
function cajaDe(items: InmuebleEvaluado[], cumple: (e: InmuebleEvaluado) => boolean): LngLatBounds {
  const b = new LngLatBounds()
  for (const e of items) if (cumple(e)) b.extend([e.inmueble.lon, e.inmueble.lat])
  return b
}

/** Extiende una caja con las coordenadas de un polígono o multipolígono. */
function extenderGeom(b: LngLatBounds, g: Geometry | null | undefined) {
  if (!g) return
  const pasar = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') b.extend([c[0] as number, c[1] as number])
    else if (Array.isArray(c)) c.forEach(pasar)
  }
  if ('coordinates' in g) pasar(g.coordinates)
}

/** Aplica la vista de color a los puntos (en riesgo, antes y después usan su propio nivel). */
function pintarVista(map: MLMap, vista: VistaMapa, tresD = false) {
  map.setPaintProperty('riesgo-antes', 'circle-color', colorPunto(vista, 'antes'))
  map.setPaintProperty('riesgo-despues', 'circle-color', colorPunto(vista, 'despues'))
  // Los resplandores rojos solo tienen sentido coloreando por riesgo
  const glow = vista === 'riesgo' && !tresD ? 'visible' : 'none'
  map.setLayoutProperty('glow-antes', 'visibility', glow)
  map.setLayoutProperty('glow-despues', 'visibility', glow)
}

/** Feature más cercano al cursor dentro de una tolerancia en píxeles. */
function masCercano(map: MLMap, ev: MapMouseEvent, capas: string[], tol = 7): MapGeoJSONFeature | null {
  const { x, y } = ev.point
  const capasExistentes = capas.filter((c) => map.getLayer(c))
  if (!capasExistentes.length) return null
  const fs = map.queryRenderedFeatures([[x - tol, y - tol], [x + tol, y + tol]], { layers: capasExistentes })
  let mejor: MapGeoJSONFeature | null = null
  let dMin = Infinity
  for (const f of fs) {
    const c = (f.geometry as unknown as { coordinates: [number, number] }).coordinates
    const p = map.project(c)
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < dMin) ((dMin = d), (mejor = f))
  }
  return mejor
}

export default function MapView({ inmuebles, zonas, despues, zonaSel, inmuebleSel, onSelect, barrios, alerta = [], reportes = [], modoReporte = false, onReportar, vista = 'riesgo', tresD = false, capasCiudad = true, amenaza = null, publico = false, datasetId = '', tema = 'claro', centrarTick = 0, modoReto = 'hex' }: Props) {
  const claro = tema === 'claro'
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const listo = useRef(false)
  const pendientes = useRef<(() => void)[]>([])
  const cuandoListo = (fn: () => void) => (listo.current ? fn() : pendientes.current.push(fn))
  const encuadradoId = useRef<string | null>(null)
  const cargadas = useRef(new Set<string>())
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(false)

  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const datosRef = useRef({ inmuebles, zonas, despues, barrios, reportes })
  datosRef.current = { inmuebles, zonas, despues, barrios, reportes }
  const vistaRef = useRef(vista)
  vistaRef.current = vista
  const tresDRef = useRef(tresD)
  tresDRef.current = tresD
  const publicoRef = useRef(publico)
  publicoRef.current = publico
  const reporteRef = useRef({ modoReporte, onReportar })
  reporteRef.current = { modoReporte, onReportar }

  useEffect(() => {
    const map = new MLMap({
      container: ref.current!,
      style: claro ? ESTILO_CLARO : ESTILO_OSCURO,
      center: [-74.805, 10.97],
      zoom: 12.2,
      minZoom: 11.4,
      maxZoom: 18,
      maxBounds: LIMITE_BARRANQUILLA,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    map.addControl(new NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right')
    map.addControl(new ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-right')
    const tooltip = new Popup({ closeButton: false, closeOnClick: false, offset: 10, className: 'tt-popup', maxWidth: '260px' })

    map.on('error', () => setError((e) => e || !map.loaded()))
    map.on('load', () => {
      const d = datosRef.current
      tematizarBase(map, claro)
      registrarIconos(map)
      // Se inician vacías: el efecto de datos las llena una sola vez (evita doble cálculo y doble setData)
      map.addSource('inmuebles', { type: 'geojson', data: VACIO })
      map.addSource('zonas', { type: 'geojson', data: VACIO })
      map.addSource('barrios', { type: 'geojson', data: VACIO, promoteId: 'barrio' })

      // Polígonos oficiales de los 179 barrios de Barranquilla (se cargan bajo demanda con caché en memoria)
      map.addSource('barrios-ciudad', { type: 'geojson', data: VACIO })
      map.addLayer({
        id: 'barrios-ciudad-fill',
        type: 'fill',
        source: 'barrios-ciudad',
        layout: { visibility: 'none' },
        paint: {
          'fill-color': claro ? '#e2e8f0' : '#1e293b',
          'fill-opacity': claro ? 0.3 : 0.22,
        },
      })
      map.addLayer({
        id: 'barrios-ciudad-line',
        type: 'line',
        source: 'barrios-ciudad',
        layout: { visibility: 'none' },
        paint: {
          'line-color': claro ? '#64748b' : '#475569',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 14, 1.15],
          'line-opacity': claro ? 0.55 : 0.45,
        },
      })

      // Barrios: relleno por riesgo promedio (toda la ciudad queda pintada, incluso sin datos)
      map.addLayer({
        id: 'barrios-fill',
        type: 'fill',
        source: 'barrios',
        paint: {
          'fill-color': colorBarrio('nivelA'),
          'fill-color-transition': TRANSICION,
          // Más color de lejos (lectura por barrio) y menos de cerca (lectura por manzana)
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11, ['match', ['get', 'nivelA'], 'nodata', 0.04, 'sin', 0.1, 0.26], 15, ['match', ['get', 'nivelA'], 'nodata', 0.03, 'sin', 0.06, 0.12]],
        },
      })
      map.addLayer({
        id: 'barrios-line',
        type: 'line',
        source: 'barrios',
        filter: ['!=', ['get', 'nivelA'], 'nodata'],
        paint: { 'line-color': '#5b7694', 'line-width': 0.6, 'line-opacity': 0.55 },
      })
      map.addLayer({
        id: 'barrios-nodata',
        type: 'line',
        source: 'barrios',
        filter: ['==', ['get', 'nivelA'], 'nodata'],
        paint: { 'line-color': '#8ea3b8', 'line-width': 0.8, 'line-opacity': 0.6, 'line-dasharray': [2, 2] },
      })
      map.addLayer({
        id: 'barrios-alerta-fill',
        type: 'fill',
        source: 'barrios',
        filter: ['in', ['get', 'barrio'], ['literal', []]],
        paint: { 'fill-color': '#ef4444', 'fill-opacity': 0.1 },
      })
      map.addLayer({
        id: 'barrios-hover',
        type: 'line',
        source: 'barrios',
        paint: { 'line-color': '#e2e8f0', 'line-width': 1.6, 'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.85, 0] },
      })
      map.addLayer({
        id: 'barrios-alerta',
        type: 'line',
        source: 'barrios',
        filter: ['in', ['get', 'barrio'], ['literal', []]],
        paint: { 'line-color': '#ef4444', 'line-width': 2.2, 'line-opacity': 0.9 },
      })
      map.addLayer({
        id: 'barrio-sel',
        type: 'line',
        source: 'barrios',
        filter: ['==', ['get', 'barrio'], ''],
        paint: { 'line-color': '#fcc84a', 'line-width': 2.5 },
      })

      // Vista 3D: columnas por barrio con altura = personas en riesgo (oculta hasta activarla)
      map.addLayer({
        id: 'barrios-3d',
        type: 'fill-extrusion',
        source: 'barrios',
        filter: ['all', ['!=', ['get', 'nivelA'], 'nodata'], ['!=', ['get', 'nivelA'], 'sin']],
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': colorBarrio('nivelA'),
          'fill-extrusion-height': altura3D(0),
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.88,
          'fill-extrusion-vertical-gradient': true,
        },
      })
      // Zonas del plan: contorno verde que se enciende al ejecutar el plan (en plano y en 3D)
      const ENPLAN: FilterSpecification = ['==', ['get', 'enPlan'], 1]
      map.addLayer({
        id: 'plan-brillo',
        type: 'line',
        source: 'barrios',
        filter: ENPLAN,
        layout: { 'line-join': 'round' },
        paint: { 'line-color': '#2dd4a7', 'line-width': 9, 'line-blur': 6, 'line-opacity': 0, 'line-opacity-transition': { duration: 900 } },
      })
      map.addLayer({
        id: 'plan-borde',
        type: 'line',
        source: 'barrios',
        filter: ENPLAN,
        layout: { 'line-join': 'round' },
        paint: { 'line-color': '#5eead4', 'line-width': 2.2, 'line-opacity': 0, 'line-opacity-transition': { duration: 900 } },
      })
      // Sample del reto: cada zona es una mancha de afectación del color de su riesgo.
      // Halo difuso hacia afuera (área media), núcleo más intenso (franja de amenaza alta) y cauce fino.
      map.addSource('reto-amenaza', { type: 'geojson', data: VACIO })
      const ZONA_MEDIA: FilterSpecification = ['all', ['==', ['get', 'elemento'], 'zona'], ['==', ['get', 'nivel_amenaza'], 'media']]
      map.addLayer({
        id: 'reto-halo',
        type: 'line',
        source: 'reto-amenaza',
        filter: ZONA_MEDIA,
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': colorBarrio('nivelA'),
          'line-color-transition': TRANSICION,
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, 7, 14, 22, 17, 60],
          'line-blur': ['interpolate', ['exponential', 1.6], ['zoom'], 11, 7, 14, 22, 17, 60],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.4, 15, 0.25],
        },
      })
      map.addLayer({
        id: 'reto-media',
        type: 'fill',
        source: 'reto-amenaza',
        filter: ZONA_MEDIA,
        paint: {
          'fill-color': colorBarrio('nivelA'),
          'fill-color-transition': TRANSICION,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.3, 15, 0.1],
        },
      })
      map.addLayer({
        id: 'reto-alta',
        type: 'fill',
        source: 'reto-amenaza',
        filter: ['all', ['==', ['get', 'elemento'], 'zona'], ['==', ['get', 'nivel_amenaza'], 'alta']],
        paint: {
          'fill-color': colorBarrio('nivelA'),
          'fill-color-transition': TRANSICION,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.42, 15, 0.2],
        },
      })
      map.addLayer({
        id: 'reto-borde',
        type: 'line',
        source: 'reto-amenaza',
        filter: ZONA_MEDIA,
        layout: { 'line-join': 'round' },
        paint: { 'line-color': colorBarrio('nivelA'), 'line-color-transition': TRANSICION, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 15, 1.8], 'line-opacity': 0.75 },
      })
      // Calor de riesgo: de lejos, cada zona se lee como un área (no como una franja de 150 m que en
      // pantalla mide 4 px). Pesa el puntaje de cada inmueble expuesto y se apaga al acercarse,
      // donde ya se ven la mancha de la zona y los puntos. No identifica inmuebles: radio grande y sin zoom cercano.
      map.addLayer({
        id: 'reto-calor',
        type: 'heatmap',
        source: 'inmuebles',
        filter: ['==', ['get', 'expuesto'], 1],
        layout: { visibility: 'none' },
        paint: {
          'heatmap-weight': PESO_CALOR('score'),
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 14, 1.3, 17, 1.6],
          'heatmap-radius': ['interpolate', ['exponential', 1.5], ['zoom'], 11, 22, 13, 38, 15, 62, 18, 90],
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 13.5, 0.6, 17, 0.45],
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0,0,0,0)',
            0.12,
            'rgba(45, 212, 167, 0.35)',
            0.35,
            NIVEL_COLOR.medio,
            0.6,
            NIVEL_COLOR.alto,
            0.85,
            NIVEL_COLOR.critico,
          ],
        },
      })
      map.addLayer({
        id: 'reto-cauce',
        type: 'line',
        source: 'reto-amenaza',
        filter: ['==', ['get', 'elemento'], 'cauce'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#0ea5e9', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 15, 2.6], 'line-opacity': 0.85 },
      })
      // Agua corriendo por el cauce (guiones animados encima de la línea azul)
      map.addLayer({
        id: 'reto-cauce-flujo',
        type: 'line',
        source: 'reto-amenaza',
        filter: ['==', ['get', 'elemento'], 'cauce'],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': '#e0f2fe', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 15, 2.4], 'line-opacity': 0.9, 'line-dasharray': FLUJO[0] },
      })
      // Zonas oficiales de inundación del Distrito (POT U-11): se cargan bajo demanda (~872 KB) solo cuando se activan
      map.addSource('inundacion-pot', { type: 'geojson', data: VACIO })
      map.addLayer({
        id: 'inundacion-pot',
        type: 'fill',
        source: 'inundacion-pot',
        minzoom: 11,
        paint: {
          'fill-color': ['match', ['get', 'nivel'], 'alto', '#1d4ed8', 'medio', '#3b82f6', '#93c5fd'],
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.35, 14, 0.6],
        },
      })
      // Borde claro: las franjas de calle miden ~7 m y sin él se pierden sobre el relleno del barrio
      map.addLayer({
        id: 'inundacion-pot-borde',
        type: 'line',
        source: 'inundacion-pot',
        minzoom: 12,
        paint: {
          'line-color': ['match', ['get', 'nivel'], 'alto', '#60a5fa', 'medio', '#7dd3fc', '#bae6fd'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 15, 1.6],
          'line-opacity': 0.85,
        },
      })
      // Influencia de arroyos del Distrito (~807 KB): se carga bajo demanda solo en capas de ciudad o Calor y cauces
      map.addSource('arroyos-estado', { type: 'geojson', data: VACIO })
      map.addLayer({
        id: 'arroyos-estado',
        type: 'fill',
        source: 'arroyos-estado',
        minzoom: 11,
        paint: { 'fill-color': '#000', 'fill-opacity': 0 },
      })
      // Con el sample: los arroyos reales del Distrito, para ver que el cauce de cada zona sigue uno real
      map.addLayer({
        id: 'arroyos-reales-reto',
        type: 'fill',
        source: 'arroyos-estado',
        minzoom: 12,
        layout: { visibility: 'none' },
        paint: { 'fill-color': '#0ea5e9', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0.1, 15, 0.22] },
      })
      map.addLayer({
        id: 'arroyos-sin-canalizar',
        type: 'line',
        source: 'arroyos-estado',
        minzoom: 11,
        filter: ['==', ['get', 'estado'], 'no canalizado'],
        paint: { 'line-color': '#e2e8f0', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 15, 1.8], 'line-dasharray': [1.5, 1.5], 'line-opacity': 0.75 },
      })
      // Arroyos y caños de OSM (vienen en las teselas de CARTO) por encima de los barrios:
      // son el contexto de la amenaza de inundación, con su nombre al acercarse
      const agua = map.getLayer('waterway')
      if (agua && 'source' in agua) {
        const fuenteAgua = { source: agua.source as string, 'source-layer': agua.sourceLayer ?? 'waterway' }
        map.addLayer({
          id: 'arroyos',
          type: 'line',
          ...fuenteAgua,
          minzoom: 11,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#38bdf8',
            'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 14, 2.4, 17, 5],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 14, 0.85],
          },
        })
        map.addLayer({
          id: 'arroyos-nombre',
          type: 'symbol',
          ...fuenteAgua,
          minzoom: 13.5,
          layout: {
            'symbol-placement': 'line',
            'text-field': ['get', 'name'],
            'text-font': ['Open Sans Bold', 'Noto Sans Bold'],
            'text-size': 11,
            'text-letter-spacing': 0.05,
          },
          paint: { 'text-color': '#7dd3fc', 'text-halo-color': '#08121f', 'text-halo-width': 1.6 },
        })
      }
      map.addSource('hex', { type: 'geojson', data: VACIO })
      map.addLayer({
        id: 'hex-fill',
        type: 'fill',
        source: 'hex',
        layout: { visibility: 'none' },
        paint: {
          'fill-color': colorBarrio('nivelA'),
          'fill-color-transition': TRANSICION,
          'fill-opacity': claro ? 0.62 : 0.52,
        },
      })
      map.addLayer({
        id: 'hex-borde',
        type: 'line',
        source: 'hex',
        layout: { visibility: 'none' },
        paint: {
          'line-color': claro ? '#ffffff' : '#08121f',
          'line-width': 1.2,
          'line-opacity': 0.85,
        },
      })
      // Inmuebles sin amenaza: contexto tenue
      map.addLayer({
        id: 'sin-amenaza',
        type: 'circle',
        source: 'inmuebles',
        filter: ['==', ['get', 'expuesto'], 0],
        paint: { 'circle-radius': RADIO, 'circle-color': '#64748b', 'circle-opacity': 0.25 },
      })
      // Halo de la zona seleccionada
      map.addLayer({
        id: 'zona-halo',
        type: 'circle',
        source: 'inmuebles',
        filter: ['==', ['get', 'barrio'], ''],
        paint: { 'circle-radius': RADIO_HALO, 'circle-color': '#ffffff', 'circle-opacity': 0.08, 'circle-blur': 0.6 },
      })
      // Resplandor sutil de los críticos: destaca sin emborronar puntos vecinos
      for (const estado of ['antes', 'despues'] as const) {
        map.addLayer({
          id: `glow-${estado}`,
          type: 'circle',
          source: 'inmuebles',
          filter: ['all', ['==', ['get', 'expuesto'], 1], ['==', ['get', estado], 'critico']] as FilterSpecification,
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['*', 3.5, ['get', 'r']], 14, ['*', 8, ['get', 'r']], 17, ['*', 14, ['get', 'r']]],
            'circle-color': NIVEL_COLOR.critico,
            'circle-blur': 0.85,
            'circle-opacity': estado === 'antes' ? 0.24 : 0,
            'circle-opacity-transition': TRANSICION,
          },
        })
      }
      // Antes y después: puntos nítidos con borde oscuro fino para que no se empasten entre sí
      for (const estado of ['antes', 'despues'] as const) {
        map.addLayer({
          id: `riesgo-${estado}`,
          type: 'circle',
          source: 'inmuebles',
          filter: EXPUESTO,
          paint: {
            'circle-radius': radioNivel(estado),
            'circle-color': colorPorNivel(estado),
            'circle-opacity': estado === 'antes' ? 0.94 : 0,
            'circle-opacity-transition': TRANSICION,
            'circle-stroke-width': claro ? 1 : 0.85,
            'circle-stroke-color': claro ? '#ffffff' : '#08121f',
            'circle-stroke-opacity': estado === 'antes' ? 0.9 : 0,
            'circle-stroke-opacity-transition': TRANSICION,
          },
        })
      }
      // Críticos que bajan de nivel: anillo verde al ejecutar el plan
      map.addLayer({
        id: 'bajaron',
        type: 'circle',
        source: 'inmuebles',
        filter: BAJARON,
        paint: {
          'circle-radius': RADIO_HALO,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#2dd4a7',
          'circle-stroke-opacity': 0,
          'circle-stroke-opacity-transition': { duration: 600, delay: 700 },
        },
      })
      // Inmueble seleccionado
      map.addLayer({
        id: 'inmueble-sel',
        type: 'circle',
        source: 'inmuebles',
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': RADIO_HALO,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#fcc84a',
        },
      })
      map.addSource('reportes', { type: 'geojson', data: aReportes(d.reportes) })
      // Glifo de la amenaza sobre cada manzana al acercarse
      map.addLayer({
        id: 'riesgo-glifo',
        type: 'symbol',
        source: 'inmuebles',
        minzoom: 15,
        filter: EXPUESTO,
        layout: {
          'icon-image': ['concat', 'glifo-', ['get', 'amenaza']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 15, 0.55, 17, 1.1],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
        paint: { 'icon-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.6, 0.9] },
      })
      // Zonas: insignia con el icono de la medida (color) y la amenaza dominante, más «orden. barrio»
      map.addLayer({
        id: 'zonas-label',
        type: 'symbol',
        source: 'zonas',
        // Con muchos barrios, se rotula por escalones: la ciudad entera solo con el plan y las 6 primeras
        // (las insignias siempre se dibujan y a zoom bajo se amontonaban), luego las 12 primeras, y todas de cerca
        filter: [
          'any',
          ['>=', ['zoom'], 14],
          ['==', ['get', 'enPlan'], 1],
          ['<=', ['get', 'orden'], ['step', ['zoom'], 6, 12.5, 12]],
        ],
        layout: {
          'icon-image': ['get', 'icono'],
          // Las zonas del plan, más grandes que las que quedan fuera del presupuesto
          'icon-size': ['interpolate', ['linear'], ['zoom'], 11, ['case', ['==', ['get', 'enPlan'], 1], 0.78, 0.6], 15, ['case', ['==', ['get', 'enPlan'], 1], 1.05, 0.8]],
          'icon-offset': [3, 3],
          'text-field': ['get', 'label'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10.5, 15, 14],
          'text-font': ['Open Sans Bold', 'Noto Sans Bold'],
          // El rótulo prueba otro lado del icono si choca (antes, a zoom bajo, «2. El Bosque» desaparecía
          // tapado por «1. Villas de San Pablo»)
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
          'text-radial-offset': ['interpolate', ['linear'], ['zoom'], 11, 1.2, 15, 1.5],
          'text-justify': 'auto',
          'text-optional': true,
          // La insignia siempre se dibuja (a zoom bajo solo hay plan + 12 primeras); el texto sí evita choques
          'icon-allow-overlap': true,
          'symbol-sort-key': ['get', 'orden'],
        },
        paint: {
          'icon-opacity': ['case', ['==', ['get', 'enPlan'], 1], 1, 0.78],
          'text-color': claro ? ['case', ['==', ['get', 'enPlan'], 1], '#0f172a', '#475569'] : ['case', ['==', ['get', 'enPlan'], 1], '#f1f5f9', '#94a3b8'],
          'text-halo-color': claro ? '#ffffff' : '#08121f',
          'text-halo-width': 1.8,
        },
      })
      // Alerta temprana: triángulo sobre los barrios avisados
      map.addLayer({
        id: 'alerta-icono',
        type: 'symbol',
        source: 'zonas',
        filter: ['in', ['get', 'barrio'], ['literal', []]],
        layout: {
          'icon-image': 'alerta-roja',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 15, 1],
          'icon-offset': [-14, -16],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })
      // Reportes ciudadanos: pin con el icono del tipo de reporte
      map.addLayer({
        id: 'reportes',
        type: 'symbol',
        source: 'reportes',
        layout: {
          'icon-image': ['concat', 'rep-', ['get', 'clave']],
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })

      const capasClic = ['riesgo-antes', 'sin-amenaza']
      map.on('click', (ev: MapMouseEvent) => {
        const rep = reporteRef.current
        if (rep.modoReporte && rep.onReportar) {
          rep.onReportar(ev.lngLat.lng, ev.lngLat.lat)
          return
        }
        const etiqueta = map.queryRenderedFeatures(ev.point, { layers: ['zonas-label'] })[0]
        const f = !publicoRef.current ? masCercano(map, ev, capasClic) : null
        const hex = map.queryRenderedFeatures(ev.point, { layers: ['hex-fill'] })[0]
        if (hex?.properties?.barrio) {
          onSelectRef.current(String(hex.properties.barrio), null)
          return
        }
        const poli = map.queryRenderedFeatures(ev.point, { layers: ['barrios-fill', 'barrios-3d'] })[0]
        if (f) onSelectRef.current(String(f.properties.barrio), String(f.properties.id))
        else if (etiqueta) onSelectRef.current(String(etiqueta.properties.barrio), null)
        else if (poli && poli.properties.nivelA !== 'nodata') onSelectRef.current(String(poli.properties.barrio), null)
      })
      map.on('mousemove', (ev: MapMouseEvent) => {
        if (reporteRef.current.modoReporte) {
          map.getCanvas().style.cursor = 'crosshair'
          tooltip.remove()
          return
        }
        const rf = map.queryRenderedFeatures(ev.point, { layers: ['reportes'] })[0]
        if (rf) {
          map.getCanvas().style.cursor = 'pointer'
          const p = rf.properties
          tooltip
            .setLngLat((rf.geometry as unknown as { coordinates: [number, number] }).coordinates)
            .setHTML(`<div class="tt"><div class="tt-head"><b>${esc(String(p.tipo))}</b><span>${esc(String(p.fecha))}</span></div><div class="tt-sub">Reporte ciudadano · ${esc(String(p.barrio))}${p.texto ? ` · ${esc(String(p.texto))}` : ''}</div></div>`)
            .addTo(map)
          return
        }
        const f = !publicoRef.current ? masCercano(map, ev, ['riesgo-antes']) : null
        const hex = !f && map.getLayer('hex-fill') ? map.queryRenderedFeatures(ev.point, { layers: ['hex-fill'] })[0] : undefined
        const etiqueta = !f && !hex && map.queryRenderedFeatures(ev.point, { layers: ['zonas-label'] }).length > 0
        const poli = !f && !hex ? map.queryRenderedFeatures(ev.point, { layers: ['barrios-fill', 'barrios-3d'] })[0] : undefined
        const bajo = poli ?? map.queryRenderedFeatures(ev.point, { layers: ['barrios-fill', 'barrios-3d'] })[0]
        const agua = !f && !hex && map.getLayer('inundacion-pot') ? map.queryRenderedFeatures(ev.point, { layers: ['inundacion-pot'] })[0] : undefined
        const arroyo = agua && map.getLayer('arroyos-estado') ? map.queryRenderedFeatures(ev.point, { layers: ['arroyos-estado'] })[0] : undefined
        marcarHover(bajo && bajo.properties.nivelA !== 'nodata' ? String(bajo.properties.barrio) : null)
        map.getCanvas().style.cursor = f || hex || etiqueta || (poli && poli.properties.nivelA !== 'nodata') ? 'pointer' : ''
        if (f) {
          tooltip
            .setLngLat((f.geometry as unknown as { coordinates: [number, number] }).coordinates)
            .setHTML(htmlTooltip(f.properties, datosRef.current.despues))
            .addTo(map)
        } else if (hex?.properties?.barrio) {
          tooltip.setLngLat(ev.lngLat).setHTML(htmlHex(hex.properties, datosRef.current.despues)).addTo(map)
        } else if (agua) {
          // Franja oficial de inundación: nivel, lámina de agua y fuente (trazabilidad del dato)
          const n = String(agua.properties.nivel)
          tooltip
            .setLngLat(ev.lngLat)
            .setHTML(
              `<div class="tt"><div class="tt-head"><b>Zona que se inunda</b><span>Amenaza ${esc(n)}</span></div>` +
                `<div class="tt-sub">Lámina de agua: ${esc(String(agua.properties.profundidad))}${poli ? ` · ${esc(String(poli.properties.barrio))}` : ''}</div>` +
                (arroyo
                  ? `<div class="tt-sub">Arroyo ${arroyo.properties.estado === 'canalizado' ? 'ya canalizado' : '<b>sin canalizar</b>'} (Distrito, influencia de arroyos)</div>`
                  : '') +
                `<div class="tt-sub">POT de Barranquilla, mapa U-11 (Decreto 0893 de 2024)</div></div>`,
            )
            .addTo(map)
        } else if (poli) {
          tooltip.setLngLat(ev.lngLat).setHTML(htmlBarrio(poli.properties, datosRef.current.despues)).addTo(map)
        } else tooltip.remove()
      })
      let hover: string | null = null
      function marcarHover(b: string | null) {
        if (b === hover) return
        if (hover) map.setFeatureState({ source: 'barrios', id: hover }, { hover: false })
        if (b) map.setFeatureState({ source: 'barrios', id: b }, { hover: true })
        hover = b
      }
      map.on('mouseout', () => (tooltip.remove(), marcarHover(null)))

      listo.current = true
      pendientes.current.splice(0).forEach((fn) => fn())
      // Oculta el spinner en cuanto arranca el primer render (sin bloquear esperando cada tesela lejana)
      map.once('render', () => setCargando(false))
      setTimeout(() => setCargando(false), 600)
    })
    return () => {
      listo.current = false
      pendientes.current = []
      cargadas.current.clear()
      tooltip.remove()
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Datos
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      ;(map.getSource('inmuebles') as GeoJSONSource | undefined)?.setData(aGeoJSON(inmuebles))
      ;(map.getSource('hex') as GeoJSONSource | undefined)?.setData(mallaHexagonal(inmuebles, zonas))
      ;(map.getSource('zonas') as GeoJSONSource | undefined)?.setData(etiquetas(zonas, inmuebles))
      const conRiesgo = barriosConRiesgo(barrios, zonas, inmuebles)
      // Con el sample, el área de cada zona se dibuja suavizada y la mancha toma el color de su riesgo
      ;(map.getSource('barrios') as GeoJSONSource | undefined)?.setData(amenaza ? suavizar(conRiesgo) : conRiesgo)
      ;(map.getSource('reto-amenaza') as GeoJSONSource | undefined)?.setData(amenaza ? amenazaConNivel(amenaza, conRiesgo) : VACIO)
      // Primera carga (o cambio de datos): encuadrar todo el territorio
      const n = inmuebles.length
      if (n && encuadradoId.current !== datasetId) {
        encuadradoId.current = datasetId
        // Núcleo urbano (sin las manzanas rurales sueltas del oeste) más las 3 zonas prioritarias,
        // para que la ciudad se vea grande y ninguna respuesta de la Pregunta 1 quede fuera
        const b = nucleo(inmuebles, 0.02)
        const top = new Set(zonas.filter((z) => z.orden <= 3).map((z) => z.barrio))
        inmuebles.forEach((e) => top.has(claveZona(e.inmueble)) && b.extend([e.inmueble.lon, e.inmueble.lat]))
        // Margen para los botones de arriba y la leyenda de abajo, medidos en pantalla
        map.fitBounds(b, { padding: margenesOcupados(map), duration: 0 })
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inmuebles, zonas, barrios, amenaza])

  // Capas del sample, capas de la ciudad y consulta pública
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      const vis = (on: boolean) => (on ? 'visible' : 'none')
      // Con el sample, el borde de la mancha ya marca la zona: sin la línea gris de barrio encima
      map.setPaintProperty('barrios-line', 'line-opacity', amenaza ? 0 : 0.55)
      const verHex = !!amenaza && modoReto === 'hex'
      const verPoligonos = !!amenaza && modoReto === 'zonas'
      const verCalor = !!amenaza && modoReto === 'zonas'
      const verPuntos = !tresDRef.current && (!publico || (!!amenaza && modoReto === 'puntos'))
      const asegurarGeo = (sourceId: string, url: string) => {
        if (cargadas.current.has(sourceId)) return
        cargadas.current.add(sourceId)
        cargarGeoCache(url).then((g) => {
          if (listo.current && mapRef.current === map) (map.getSource(sourceId) as GeoJSONSource | undefined)?.setData(g)
        })
      }
      if (amenaza) asegurarGeo('barrios-ciudad', '/data/real/barrios.geojson')
      if (capasCiudad || verPoligonos) {
        asegurarGeo('inundacion-pot', '/data/real/inundacion_pot.geojson')
        asegurarGeo('arroyos-estado', '/data/real/arroyos_estado.geojson')
      }
      for (const id of ['barrios-ciudad-fill', 'barrios-ciudad-line'])
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(!!amenaza))
      for (const id of ['hex-fill', 'hex-borde'])
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(verHex))
      // En «Calor y cauces» muestra polígonos y cauces del sample (requisito 2) + arroyos reales del POT
      for (const id of ['reto-halo', 'reto-media', 'reto-alta', 'reto-borde', 'reto-cauce', 'reto-cauce-flujo', 'arroyos-reales-reto'])
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(verPoligonos))
      if (map.getLayer('reto-calor')) {
        map.setLayoutProperty('reto-calor', 'visibility', vis(verCalor))
        map.setPaintProperty(
          'reto-calor',
          'heatmap-opacity',
          publico
            ? ['interpolate', ['linear'], ['zoom'], 11, 0.8, 14, 0.6, 18, 0.45]
            : ['interpolate', ['linear'], ['zoom'], 11, 0.75, 13.5, 0.45, 15.5, 0],
        )
      }
      if (map.getLayer('barrios-fill')) map.setLayoutProperty('barrios-fill', 'visibility', vis(!tresDRef.current && (!amenaza || modoReto === 'zonas')))
      for (const id of ['inundacion-pot', 'inundacion-pot-borde'])
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(capasCiudad || verPoligonos))
      for (const id of ['arroyos-estado', 'arroyos-sin-canalizar', 'arroyos', 'arroyos-nombre'])
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(capasCiudad))
      // En modo Puntos se muestran los puntos agrupados (en consulta pública son anónimos: sin clic ni tooltip de vivienda)
      for (const id of ['sin-amenaza', 'zona-halo', 'glow-antes', 'glow-despues', 'riesgo-antes', 'riesgo-despues', 'bajaron', 'inmueble-sel', 'riesgo-glifo'])
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(verPuntos))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amenaza, capasCiudad, publico, modoReto])

  /**
   * Ola de color: hacia «después», las zonas cambian una a una en orden de prioridad; de vuelta a «antes»,
   * todas regresan juntas y rápido. Con «menos movimiento» del sistema, el cambio es inmediato.
   */
  const animarOla = (haciaDespues: boolean) => {
    let raf = 0
    const map = mapRef.current
    const pintar = (T: number) => {
      if (!map || !listo.current) return
      for (const [id, prop] of CAPAS_OLA) if (map.getLayer(id)) map.setPaintProperty(id, prop, colorOla(T))
    }
    const maxOrden = Math.max(1, ...datosRef.current.zonas.filter((z) => z.enPlan).map((z) => z.orden))
    const total = (maxOrden - 1) * OLA_PASO + OLA_DUR
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cuandoListo(() => pintar(haciaDespues ? total : 0))
      return { cancelar: () => undefined }
    }
    const dur = haciaDespues ? total * 1000 : 600
    let inicio = -1
    const paso = (t: number) => {
      if (inicio < 0) inicio = t
      const k = Math.min(1, (t - inicio) / dur)
      pintar(haciaDespues ? k * total : (1 - k) * total)
      if (k < 1) raf = requestAnimationFrame(paso)
    }
    cuandoListo(() => (raf = requestAnimationFrame(paso)))
    return { cancelar: () => cancelAnimationFrame(raf) }
  }

  // Pulso suave de los críticos y agua corriendo por los cauces (30 cuadros/s; nada si el sistema pide menos movimiento)
  useEffect(() => {
    const map = mapRef.current
    if (!map || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let ultimo = 0
    let ultimoFlujo = 0
    let k = 0
    const radioGlow = (m: number): ExpressionSpecification => [
      'interpolate',
      ['linear'],
      ['zoom'],
      11,
      ['*', 3.5 * m, ['get', 'r']],
      14,
      ['*', 8 * m, ['get', 'r']],
      17,
      ['*', 14 * m, ['get', 'r']],
    ]
    const cuadro = (t: number) => {
      raf = requestAnimationFrame(cuadro)
      if (!listo.current || t - ultimo < 33) return
      ultimo = t
      const m = 1 + 0.35 * ((Math.sin(t / 420) + 1) / 2)
      for (const id of ['glow-antes', 'glow-despues'])
        if (map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none') map.setPaintProperty(id, 'circle-radius', radioGlow(m))
      if (t - ultimoFlujo > 70 && map.getLayer('reto-cauce-flujo') && map.getLayoutProperty('reto-cauce-flujo', 'visibility') !== 'none') {
        ultimoFlujo = t
        k = (k + 1) % FLUJO.length
        map.setPaintProperty('reto-cauce-flujo', 'line-dasharray', FLUJO[k])
      }
    }
    raf = requestAnimationFrame(cuadro)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Antes / después: fundido cruzado
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      map.setPaintProperty('riesgo-antes', 'circle-opacity', despues ? 0 : 0.9)
      map.setPaintProperty('riesgo-antes', 'circle-stroke-opacity', despues ? 0 : 1)
      map.setPaintProperty('riesgo-despues', 'circle-opacity', despues ? 0.9 : 0)
      map.setPaintProperty('riesgo-despues', 'circle-stroke-opacity', despues ? 1 : 0)
      map.setPaintProperty('bajaron', 'circle-stroke-opacity', despues ? 0.95 : 0)
      map.setPaintProperty('glow-antes', 'circle-opacity', despues ? 0 : 0.45)
      map.setPaintProperty('glow-despues', 'circle-opacity', despues ? 0.45 : 0)
      map.setPaintProperty('plan-borde', 'line-opacity', despues ? 0.95 : 0)
      map.setPaintProperty('plan-brillo', 'line-opacity', despues ? 0.55 : 0)
      // Con el plan ejecutado, cada zona atendida muestra bajo su nombre cuánto baja su gente en riesgo
      map.setPaintProperty('barrios-3d', 'fill-extrusion-color', colorBarrio(despues ? 'nivelD' : 'nivelA'))
      map.setPaintProperty('reto-calor', 'heatmap-weight', PESO_CALOR(despues ? 'scoreD' : 'score'))
      if (vistaRef.current !== 'riesgo') pintarVista(map, vistaRef.current, tresDRef.current)
    })
    const olaRaf = animarOla(despues)
    // Columnas 3D: bajan (o suben) en ~1 s; las expresiones por dato no tienen transición propia
    if (!tresD) {
      cuandoListo(() => map.setPaintProperty('barrios-3d', 'fill-extrusion-height', altura3D(despues ? 1 : 0)))
      return () => olaRaf.cancelar()
    }
    // La cámara acompaña: se acerca a las zonas del plan mientras bajan sus columnas, y vuelve al núcleo
    cuandoListo(() => {
      const plan = cajaDe(inmuebles, (e) => e.enPlan)
      if (despues && !plan.isEmpty()) encuadre3D(map, plan, 1600, 0.2)
      else if (!despues) encuadre3D(map, nucleo(inmuebles), 1300)
    })
    let raf = 0
    let inicio = -1
    const desde = despues ? 0 : 1
    const animar = (t: number) => {
      if (inicio < 0) inicio = t
      const k = Math.min(1, (t - inicio) / 1100)
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
      if (listo.current) map.setPaintProperty('barrios-3d', 'fill-extrusion-height', altura3D(desde + (1 - 2 * desde) * e))
      if (k < 1) raf = requestAnimationFrame(animar)
    }
    raf = requestAnimationFrame(animar)
    return () => (cancelAnimationFrame(raf), olaRaf.cancelar())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [despues])

  // El mapa se reajusta cuando cambia su contenedor (p. ej. al plegar el panel izquierdo)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => mapRef.current?.resize())
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Plan ejecutado: tarjeta encima de cada zona atendida con lo que se hizo y cuánto bajó (clic → panel de la zona)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !despues) return
    const marcas: Marker[] = []
    cuandoListo(() => {
      for (const z of zonas.filter((x) => x.enPlan && x.orden > 0)) {
        const pts = inmuebles.filter((e) => claveZona(e.inmueble) === z.barrio)
        if (!pts.length) continue
        const lon = pts.reduce((a, e) => a + e.inmueble.lon, 0) / pts.length
        const lat = pts.reduce((a, e) => a + e.inmueble.lat, 0) / pts.length
        const el = document.createElement('button')
        el.type = 'button'
        el.className = 'plan-marca'
        el.style.setProperty('--medida', MEDIDA_COLOR[z.medida])
        el.title = `${z.barrio}: ver detalle`
        el.innerHTML = `<span class="pm-tit"><b>#${z.orden}</b> ${MEDIDA_LABEL[z.medida]}</span><span class="pm-nom">${esc(z.barrio.replace(/^Z[A-Z]-\d+\s*/, ''))}</span><span class="pm-dato">Críticos <b>${z.niveles.critico} → ${z.nivelesDespues.critico}</b></span><span class="pm-dato">Riesgo <b>${Math.round(z.scoreMedio)} → ${Math.round(z.scoreMedioDespues)}</b></span>`
        el.addEventListener('click', (ev) => (ev.stopPropagation(), onSelectRef.current(z.barrio, null)))
        marcas.push(new Marker({ element: el, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(map))
      }
    })
    return () => marcas.forEach((m) => m.remove())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [despues, zonas])

  // Colorear por riesgo, amenaza o medida
  useEffect(() => {
    const map = mapRef.current
    if (!map || !centrarTick) return
    cuandoListo(() => {
      const b = nucleo(inmuebles, 0.01)
      if (!b.isEmpty()) map.fitBounds(b, { padding: margenesOcupados(map), duration: 700, maxZoom: 14 })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centrarTick])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => pintarVista(map, vista, tresDRef.current))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista])

  // Vista 3D: inclina la cámara y levanta las columnas; los puntos se ocultan para que se lean las columnas
  const tresDInicial = useRef(true)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const primera = tresDInicial.current
    tresDInicial.current = false
    if (primera && !tresD) return
    cuandoListo(() => {
      const vis = tresD || publico ? 'none' : 'visible'
      for (const id of ['sin-amenaza', 'zona-halo', 'glow-antes', 'glow-despues', 'riesgo-antes', 'riesgo-despues', 'bajaron', 'inmueble-sel', 'riesgo-glifo'])
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis)
      map.setLayoutProperty('barrios-fill', 'visibility', tresD ? 'none' : 'visible')
      map.setLayoutProperty('barrios-3d', 'visibility', tresD ? 'visible' : 'none')
      map.setPaintProperty('barrios-3d', 'fill-extrusion-height', altura3D(datosRef.current.despues ? 1 : 0))
      pintarVista(map, vistaRef.current, tresD)
      // Encuadra la ciudad entera inclinada (o vuelve a la vista plana)
      const b = nucleo(datosRef.current.inmuebles)
      if (b.isEmpty()) map.easeTo({ pitch: tresD ? 55 : 0, bearing: tresD ? -20 : 0, duration: 1000 })
      else if (tresD) {
        // Con el plan ejecutado se encuadran las zonas atendidas; si no, el núcleo de la ciudad
        const plan = cajaDe(datosRef.current.inmuebles, (e) => e.enPlan)
        if (datosRef.current.despues && !plan.isEmpty()) encuadre3D(map, plan, 1300, 0.2)
        else encuadre3D(map, b, 1300)
      }
      else map.fitBounds(b, { pitch: 0, bearing: 0, padding: margenesOcupados(map), duration: 900 })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tresD])

  // Selección de zona e inmueble
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      map.setFilter('zona-halo', ['==', ['get', 'barrio'], zonaSel ?? ''])
      map.setFilter('barrio-sel', ['==', ['get', 'barrio'], zonaSel ?? ''])
      map.setFilter('inmueble-sel', ['==', ['get', 'id'], inmuebleSel ?? ''])
      const borde: ExpressionSpecification | number = zonaSel ? ['case', ['==', ['get', 'barrio'], zonaSel], 1, 0] : 0
      map.setPaintProperty('riesgo-antes', 'circle-stroke-width', borde)
      map.setPaintProperty('riesgo-despues', 'circle-stroke-width', borde)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonaSel, inmuebleSel])

  // Alertas y reportes
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      const lista: FilterSpecification = ['in', ['get', 'barrio'], ['literal', alerta.map((a) => a.barrio)]]
      const rojas = alerta.filter((a) => a.nivel === 'roja').map((a) => a.barrio)
      const esRoja: ExpressionSpecification = ['in', ['get', 'barrio'], ['literal', rojas]]
      map.setFilter('barrios-alerta', lista)
      map.setFilter('barrios-alerta-fill', lista)
      map.setFilter('alerta-icono', lista)
      map.setPaintProperty('barrios-alerta', 'line-color', ['case', esRoja, '#ef4444', '#fb923c'])
      map.setPaintProperty('barrios-alerta-fill', 'fill-color', ['case', esRoja, '#ef4444', '#fb923c'])
      map.setLayoutProperty('alerta-icono', 'icon-image', ['case', esRoja, 'alerta-roja', 'alerta-naranja'])
    })
    // El contorno de los barrios en alerta late unos segundos para llamar la atención y luego queda fijo
    // (no se anima si el sistema pide menos movimiento; así el mapa no se repinta todo el tiempo)
    if (!alerta.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const fijar = () => {
      if (!listo.current) return
      map.setPaintProperty('barrios-alerta', 'line-opacity', 0.9)
      map.setPaintProperty('barrios-alerta-fill', 'fill-opacity', 0.1)
    }
    let raf = 0
    let ultimo = 0
    let inicio = -1
    const latir = (t: number) => {
      if (inicio < 0) inicio = t
      if (t - inicio > 8000) return fijar()
      raf = requestAnimationFrame(latir)
      if (t - ultimo < 50 || !listo.current) return
      ultimo = t
      const k = (Math.sin(t / 380) + 1) / 2
      map.setPaintProperty('barrios-alerta', 'line-opacity', 0.45 + 0.5 * k)
      map.setPaintProperty('barrios-alerta-fill', 'fill-opacity', 0.05 + 0.1 * k)
    }
    raf = requestAnimationFrame(latir)
    return () => (cancelAnimationFrame(raf), fijar())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerta])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => (map.getSource('reportes') as GeoJSONSource | undefined)?.setData(aReportes(reportes)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportes])
  useEffect(() => {
    const map = mapRef.current
    if (map) map.getCanvas().style.cursor = modoReporte ? 'crosshair' : ''
  }, [modoReporte])

  // Volar a la zona
  useEffect(() => {
    const map = mapRef.current
    if (!map || !zonaSel) return
    const b = cajaDe(inmuebles, (e) => claveZona(e.inmueble) === zonaSel)
    // Incluye el polígono del barrio: es más grande que la nube de manzanas
    const poli = barrios?.features.find((f) => String(f.properties?.barrio ?? '') === zonaSel)
    if (poli) extenderGeom(b, poli.geometry)
    if (b.isEmpty()) return
    // En pantalla ancha el panel de zona tapa la derecha: se encuadra en el espacio libre de la izquierda
    const { clientWidth: ancho, clientHeight: alto } = map.getContainer()
    // En tableta el panel mide 360 px (styles.css); en celular ocupa todo el ancho y no hay espacio libre
    const panel = ancho >= 760 ? Math.min(470, ancho * 0.48) : ancho >= 560 ? 420 : 30
    const padding = { top: Math.min(110, alto * 0.2), bottom: Math.min(70, alto * 0.12), left: 40, right: panel }
    const tresD = tresDRef.current
    const cam = map.cameraForBounds(b, { padding, maxZoom: tresD ? 15 : 15.5 })
    if (!cam) return
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Zoom animado: se aleja un poco y vuela a la zona, para que se note a dónde va el ojo
    map.flyTo({ ...cam, pitch: tresD ? 55 : 0, bearing: tresD ? -20 : 0, duration: quieto ? 0 : 1700, curve: 1.6, essential: false })
    if (quieto || !map.getLayer('barrio-sel')) return
    // Al llegar, el borde de la zona late dos veces
    let cuadro = 0
    const inicio = performance.now() + 1500
    const latir = (t: number) => {
      if (!map.getLayer('barrio-sel')) return
      const f = Math.max(0, (t - inicio) / 1100)
      map.setPaintProperty('barrio-sel', 'line-width', 2.5 + (f < 1 ? 5 * Math.abs(Math.sin(f * Math.PI * 2)) : 0))
      if (f < 1) cuadro = requestAnimationFrame(latir)
    }
    cuadro = requestAnimationFrame(latir)
    return () => {
      cancelAnimationFrame(cuadro)
      if (map.getLayer('barrio-sel')) map.setPaintProperty('barrio-sel', 'line-width', 2.5)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonaSel])

  return (
    <>
      <div ref={ref} className="map" />
      <div className="map-vineta" aria-hidden="true" />
      {(cargando || error) && (
        <div className="map-estado">
          {error ? (
            <>
              <b>No se pudo cargar el mapa base</b>
              <span>Revisa la conexión a internet. El ranking y el plan siguen funcionando.</span>
            </>
          ) : (
            <>
              <div className="spinner" />
              <span>Cargando mapa de Barranquilla…</span>
            </>
          )}
        </div>
      )}
    </>
  )
}
