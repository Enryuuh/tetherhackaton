import type { FeatureCollection } from 'geojson'
import type { DatosReto, Inmueble, NivelAmenazaTexto } from './schema'
import { normalizarAmenaza } from './adapter'

/**
 * Carga y limpieza del sample oficial del reto «Territorio Previene» (public/data/reto/).
 * Todo es sintético. La limpieza es explícita y queda registrada en el informe que muestra la app.
 */

export type Fila = Record<string, string>

/** CSV con comillas dobles (RFC 4180), separador coma. */
export function parseCSV(texto: string): Fila[] {
  const t = texto.replace(/^﻿/, '')
  const filas: string[][] = []
  let campo = ''
  let fila: string[] = []
  let comillas = false
  for (let k = 0; k < t.length; k++) {
    const c = t[k]
    if (comillas) {
      if (c === '"' && t[k + 1] === '"') (campo += '"'), k++
      else if (c === '"') comillas = false
      else campo += c
    } else if (c === '"') comillas = true
    else if (c === ',') fila.push(campo), (campo = '')
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[k + 1] === '\n') k++
      fila.push(campo)
      if (fila.some((x) => x !== '')) filas.push(fila)
      fila = []
      campo = ''
    } else campo += c
  }
  fila.push(campo)
  if (fila.some((x) => x !== '')) filas.push(fila)
  const [cab, ...resto] = filas
  if (!cab) return []
  return resto.map((f) => Object.fromEntries(cab.map((c, j) => [c.trim(), (f[j] ?? '').trim()])))
}

export interface InformeLimpieza {
  filasLeidas: number
  inmueblesFinales: number
  duplicados: string[]
  coordenadasInvertidas: string[]
  /** Filas descartadas por coordenadas imposibles de corregir */
  descartados: string[]
  barriosCorregidos: { de: string; a: string; filas: number }[]
  vaciosMaterial: string[]
  vaciosEstado: string[]
  construccionesNuevas: number
  nuevasSinVisita: number
  sinPersonas: number
  /** Inmuebles cuyo num_personas no coincide con la suma de sus hogares (se usa la suma de hogares) */
  personasInconsistentes: string[]
  hogares: number
  hogaresNotificables: number
}

/** Caja amplia de Colombia: sirve para detectar latitud y longitud invertidas. */
const enColombia = (lat: number, lon: number) => lat >= -4.3 && lat <= 13.6 && lon >= -82 && lon <= -66.8

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const PALABRAS_MENORES = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y'])
function tipoTitulo(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((p, k) => (k > 0 && PALABRAS_MENORES.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ')
}

/** Lleva los barrios escritos en MAYÚSCULAS a su forma canónica (la que aparece en las demás filas). */
export function normalizarBarrios(nombres: string[]): Map<string, string> {
  const canon = new Map<string, Map<string, number>>()
  for (const n of nombres) {
    if (!n || n === n.toUpperCase()) continue
    const k = sinTildes(n)
    const m = canon.get(k) ?? new Map<string, number>()
    m.set(n, (m.get(n) ?? 0) + 1)
    canon.set(k, m)
  }
  const out = new Map<string, string>()
  for (const n of new Set(nombres)) {
    if (n !== n.toUpperCase() || !/[A-ZÁÉÍÓÚÑ]/.test(n)) continue
    const m = canon.get(sinTildes(n))
    out.set(n, m ? [...m].sort((a, b) => b[1] - a[1])[0][0] : tipoTitulo(n))
  }
  return out
}

const num = (v: string | undefined, def = 0) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : def
}
const numONull = (v: string | undefined) => (v == null || v === '' ? null : num(v))
const bool = (v: string | undefined) => String(v).toLowerCase() === 'true'

/** Vulnerabilidad social por grupo SISBÉN IV del hogar. */
export const VULN_SISBEN: Record<string, number> = { A: 1, B: 0.7, C: 0.4, D: 0.1, 'Sin encuesta': 0.6 }

/** Lo que el modelo necesita de los hogares de un inmueble, ya agregado (sin filas por hogar ni teléfonos). */
export interface ResumenHogares {
  n: number
  personas: number
  menores_5: number
  adultos_mayores: number
  discapacidad: number
  sisben: number
  sisbenA: number
  tenenciaInsegura: number
  notificables: number
  canales: Record<string, number>
}

export function resumirHogares(hogares: Fila[]): Map<string, ResumenHogares> {
  const out = new Map<string, ResumenHogares>()
  for (const h of hogares) {
    const r = out.get(h.id_inmueble) ?? { n: 0, personas: 0, menores_5: 0, adultos_mayores: 0, discapacidad: 0, sisben: 0, sisbenA: 0, tenenciaInsegura: 0, notificables: 0, canales: {} }
    r.n++
    r.personas += num(h.num_personas)
    r.menores_5 += num(h.menores_5)
    r.adultos_mayores += num(h.adultos_mayores)
    r.discapacidad += num(h.personas_discapacidad)
    r.sisben += VULN_SISBEN[h.grupo_sisben] ?? 0.6
    if (h.grupo_sisben === 'A') r.sisbenA++
    if (/posesi|arriendo/i.test(h.tenencia)) r.tenenciaInsegura++
    if (bool(h.acepta_notificaciones)) {
      r.notificables++
      r.canales[h.canal_contacto_preferido] = (r.canales[h.canal_contacto_preferido] ?? 0) + 1
    }
    out.set(h.id_inmueble, r)
  }
  return out
}

/**
 * Resumen público por inmueble (public/data/reto/hogares_resumen.csv y tabla hogares_resumen de Supabase).
 * Minimización (Ley 1581 de 2012): conteos y promedios por inmueble, nunca una fila por hogar ni un teléfono.
 */
export const CANALES = ['WhatsApp', 'Llamada', 'SMS', 'Visita presencial'] as const
const COL_CANAL: Record<string, string> = { WhatsApp: 'canal_whatsapp', Llamada: 'canal_llamada', SMS: 'canal_sms', 'Visita presencial': 'canal_visita' }
export const COLUMNAS_RESUMEN = ['id_inmueble', 'hogares', 'personas', 'menores_5', 'adultos_mayores', 'personas_discapacidad', 'sisben_suma', 'hogares_sisben_a', 'tenencia_insegura', 'notificables', ...Object.values(COL_CANAL)]

export function resumenAFilas(m: Map<string, ResumenHogares>): (string | number)[][] {
  return [...m].map(([id, r]) => [id, r.n, r.personas, r.menores_5, r.adultos_mayores, r.discapacidad, Math.round(r.sisben * 1000) / 1000, r.sisbenA, r.tenenciaInsegura, r.notificables, ...CANALES.map((c) => r.canales[c] ?? 0)])
}

export function resumenDesdeFilas(filas: Fila[]): Map<string, ResumenHogares> {
  const out = new Map<string, ResumenHogares>()
  for (const f of filas) {
    const canales: Record<string, number> = {}
    for (const c of CANALES) if (num(f[COL_CANAL[c]])) canales[c] = num(f[COL_CANAL[c]])
    out.set(f.id_inmueble, {
      n: num(f.hogares),
      personas: num(f.personas),
      menores_5: num(f.menores_5),
      adultos_mayores: num(f.adultos_mayores),
      discapacidad: num(f.personas_discapacidad),
      sisben: num(f.sisben_suma),
      sisbenA: num(f.hogares_sisben_a),
      tenenciaInsegura: num(f.tenencia_insegura),
      notificables: num(f.notificables),
      canales,
    })
  }
  return out
}

/** Extrae calle y carrera (sin número de puerta) desde direccion_aprox (ej. «Calle 60 # 28-12» → [«Calle 60», «Carrera 28»]). */
function extraerVias(dir?: string): string[] {
  if (!dir) return []
  const out: string[] = []
  const m = dir.match(/^\s*(Calle|Carrera|Avenida|Diagonal|Transversal)\s+([0-9A-Za-z]+)(?:\s*#\s*([0-9A-Za-z]+))?/i)
  if (!m) return out
  const tipo = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()
  out.push(`${tipo} ${m[2]}`)
  if (m[3]) {
    const cruce = tipo === 'Calle' ? 'Carrera' : tipo === 'Carrera' ? 'Calle' : 'Cruce'
    out.push(`${cruce} ${m[3]}`)
  }
  return out
}

/** Nombre corto de la zona para rótulos: «ZI-01 San Isidro - La Esperanza». */
export function nombreZona(id: string, nombre: string): string {
  const corto = nombre.replace(/^(Inundación ribereña|Inundación|Ladera|Cobertura vegetal)\s+/i, '')
  return `${id} ${corto}`
}

export interface ZonaReto {
  id_zona: string
  nombre: string
  clave: string
  tipo: string
  localidad: string
  barrios: string
  umbral_lluvia_mm_h: number | null
}

export interface ResultadoLimpieza {
  data: Inmueble[]
  informe: InformeLimpieza
}

/**
 * Limpia el sample y lo lleva al esquema interno.
 * - Duplicados: filas idénticas por id_inmueble → se conserva la primera.
 * - Coordenadas invertidas: si (lat, lon) cae fuera de Colombia y (lon, lat) dentro, se intercambian.
 * - Barrios en MAYÚSCULAS: se llevan a su forma canónica.
 * - Material o estado vacío: se marca como «sin dato», se usa un valor conservador (0,6) y se pide visita técnica.
 * - Personas: se toma la suma de hogares.csv (fuente más detallada) si no coincide.
 */
export function limpiarReto(inmuebles: Fila[], hogares: Fila[] | Map<string, ResumenHogares>, zonas: ZonaReto[], eventos: Fila[]): ResultadoLimpieza {
  const porHogar = hogares instanceof Map ? hogares : resumirHogares(hogares)
  const totalHogares = [...porHogar.values()].reduce((a, r) => a + r.n, 0)
  const totalNotificables = [...porHogar.values()].reduce((a, r) => a + r.notificables, 0)
  const informe: InformeLimpieza = {
    filasLeidas: inmuebles.length,
    inmueblesFinales: 0,
    duplicados: [],
    coordenadasInvertidas: [],
    descartados: [],
    barriosCorregidos: [],
    vaciosMaterial: [],
    vaciosEstado: [],
    construccionesNuevas: 0,
    nuevasSinVisita: 0,
    sinPersonas: 0,
    personasInconsistentes: [],
    hogares: totalHogares,
    hogaresNotificables: totalNotificables,
  }
  const vistos = new Set<string>()
  const unicos: Fila[] = []
  for (const f of inmuebles) {
    if (vistos.has(f.id_inmueble)) {
      informe.duplicados.push(f.id_inmueble)
      continue
    }
    vistos.add(f.id_inmueble)
    unicos.push(f)
  }

  const correccion = normalizarBarrios(unicos.map((f) => f.barrio))
  for (const [de, a] of correccion) informe.barriosCorregidos.push({ de, a, filas: unicos.filter((f) => f.barrio === de).length })

  const zonaDe = new Map(zonas.map((z) => [z.id_zona, z]))
  const eventosZona = new Map<string, number>()
  for (const e of eventos) eventosZona.set(e.id_zona, (eventosZona.get(e.id_zona) ?? 0) + 1)

  const data: Inmueble[] = []
  for (const f of unicos) {
    let lat = num(f.latitud, NaN)
    let lon = num(f.longitud, NaN)
    if (!enColombia(lat, lon)) {
      if (enColombia(lon, lat)) {
        ;[lat, lon] = [lon, lat]
        informe.coordenadasInvertidas.push(f.id_inmueble)
      } else {
        informe.descartados.push(f.id_inmueble)
        continue
      }
    }
    const h = porHogar.get(f.id_inmueble)
    const personasCSV = num(f.num_personas)
    const personas = h ? h.personas : personasCSV
    if (h && h.personas !== personasCSV) informe.personasInconsistentes.push(f.id_inmueble)
    if (personas === 0) informe.sinPersonas++
    const imputado: string[] = []
    const material = f.material_predominante || null
    if (!material) (imputado.push('material'), informe.vaciosMaterial.push(f.id_inmueble))
    const estado = (['Bueno', 'Regular', 'Malo'].includes(f.estado_estructural) ? f.estado_estructural : null) as DatosReto['estado']
    if (!estado) (imputado.push('estado'), informe.vaciosEstado.push(f.id_inmueble))
    const anio = num(f.anio_construccion_aprox, 0)
    const nueva = anio >= 2026
    if (nueva) {
      informe.construccionesNuevas++
      if (!f.fecha_ultima_visita) informe.nuevasSinVisita++
    }
    const z = zonaDe.get(f.id_zona)
    const nh = h?.n ?? num(f.num_hogares, 0)
    const reto: DatosReto = {
      id_zona: f.id_zona,
      nombre_zona: z?.nombre ?? f.id_zona,
      nivel_amenaza: (['alta', 'media', 'baja'].includes(f.nivel_amenaza) ? f.nivel_amenaza : 'media') as NivelAmenazaTexto,
      fuente_amenaza: f.fuente_amenaza,
      distancia_cauce_m: numONull(f.distancia_cauce_m),
      distancia_vegetacion_m: numONull(f.distancia_vegetacion_m),
      pendiente_pct: num(f.pendiente_terreno_pct),
      material,
      estado,
      alcantarillado: bool(f.tiene_alcantarillado),
      muro: f.tiene_muro_contencion === '' ? null : bool(f.tiene_muro_contencion),
      eventos_previos: num(f.eventos_previos),
      fecha_ultimo_evento: f.fecha_ultimo_evento || null,
      anio_construccion: anio,
      ultima_visita: f.fecha_ultima_visita || null,
      uso: f.uso,
      menores_5: h ? h.menores_5 : num(f.menores_5),
      adultos_mayores: h ? h.adultos_mayores : num(f.adultos_mayores),
      discapacidad: h ? h.discapacidad : num(f.personas_discapacidad),
      sisben: h && h.n ? h.sisben / h.n : 0.6,
      hogares_sisben_a: h?.sisbenA ?? 0,
      tenencia_insegura: h && h.n ? h.tenenciaInsegura / h.n : 0,
      hogares_notificables: h?.notificables ?? 0,
      canales: h?.canales ?? {},
      eventos_zona: eventosZona.get(f.id_zona) ?? 0,
      imputado,
      construccion_nueva: nueva,
      vias: extraerVias(f.direccion_aprox),
    }
    data.push({
      id: f.id_inmueble,
      lon,
      lat,
      barrio: correccion.get(f.barrio) ?? f.barrio,
      localidad: f.localidad || 'Sin localidad',
      amenaza_tipo: normalizarAmenaza(f.tipo_amenaza),
      amenaza_nivel: reto.nivel_amenaza === 'alta' ? 0.85 : reto.nivel_amenaza === 'media' ? 0.6 : 0.35,
      material: 0.5,
      pisos: Math.max(1, Math.round(num(f.num_pisos, 1))),
      informal: f.tipo_ocupacion === 'Informal',
      estrato: Math.min(6, Math.max(1, Math.round(num(f.estrato, 2)))),
      hogares: nh,
      personas,
      ipm: reto.sisben,
      dependientes: personas ? (reto.menores_5 + reto.adultos_mayores) / personas : 0,
      zona: z?.clave ?? f.id_zona,
      reto,
    })
  }
  informe.inmueblesFinales = data.length
  return { data, informe }
}

type Geo = FeatureCollection

export function zonasDeGeoJSON(g: Geo): ZonaReto[] {
  const out = new Map<string, ZonaReto>()
  for (const f of g.features) {
    const p = f.properties ?? {}
    const id = String(p.id_zona ?? '')
    if (!id || out.has(id)) continue
    out.set(id, {
      id_zona: id,
      nombre: String(p.nombre_zona ?? id),
      clave: nombreZona(id, String(p.nombre_zona ?? id)),
      tipo: String(p.tipo_amenaza ?? ''),
      localidad: String(p.localidad ?? ''),
      barrios: String(p.barrios ?? ''),
      umbral_lluvia_mm_h: p.umbral_lluvia_mm_h == null || p.umbral_lluvia_mm_h === '' ? null : Number(p.umbral_lluvia_mm_h),
    })
  }
  return [...out.values()]
}

/** Polígono exterior (amenaza media) de cada zona, con la clave de zona en «barrio» para que el mapa lo trate como el área de la zona. */
export function areasDeZona(g: Geo): Geo {
  const zonas = new Map(zonasDeGeoJSON(g).map((z) => [z.id_zona, z]))
  return {
    type: 'FeatureCollection',
    features: g.features
      .filter((f) => f.properties?.elemento === 'zona' && f.properties?.nivel_amenaza === 'media')
      .map((f) => {
        const z = zonas.get(String(f.properties!.id_zona))!
        return { ...f, properties: { barrio: z.clave, localidad: z.localidad, id_zona: z.id_zona } }
      }),
  }
}

// ——— Geometría simple (sin dependencias) ———
type Pt = [number, number]
export function distanciaM(a: Pt, b: Pt): number {
  const R = 6371000
  const la1 = (a[1] * Math.PI) / 180
  const la2 = (b[1] * Math.PI) / 180
  const dp = la2 - la1
  const dl = ((b[0] - a[0]) * Math.PI) / 180
  return 2 * R * Math.asin(Math.sqrt(Math.sin(dp / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dl / 2) ** 2))
}
export function dentro(p: Pt, anillo: Pt[]): boolean {
  let ok = false
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]
    const [xj, yj] = anillo[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) ok = !ok
  }
  return ok
}
/** Área aproximada de un anillo en hectáreas (proyección equirectangular local). */
export function areaHa(anillo: Pt[]): number {
  const lat0 = (anillo.reduce((a, p) => a + p[1], 0) / anillo.length) * (Math.PI / 180)
  const kx = 111320 * Math.cos(lat0)
  const ky = 110540
  let s = 0
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) s += anillo[j][0] * kx * anillo[i][1] * ky - anillo[i][0] * kx * anillo[j][1] * ky
  return Math.abs(s / 2) / 10000
}

export interface GeometriaZona {
  /** Metros de cauce que pasan por la franja de amenaza alta (lo que se canaliza) */
  cauceAltaM: number
  /** Hectáreas de la franja de amenaza alta (lo que se interviene con cortafuego) */
  altaHa: number
}

export function geometriaZonas(g: Geo): Map<string, GeometriaZona> {
  const out = new Map<string, GeometriaZona>()
  const alta = new Map<string, Pt[]>()
  for (const f of g.features) {
    const p = f.properties ?? {}
    if (p.elemento === 'zona' && p.nivel_amenaza === 'alta' && f.geometry.type === 'Polygon') alta.set(String(p.id_zona), f.geometry.coordinates[0] as Pt[])
  }
  for (const [id, anillo] of alta) out.set(id, { cauceAltaM: 0, altaHa: areaHa(anillo) })
  for (const f of g.features) {
    const p = f.properties ?? {}
    if (p.elemento !== 'cauce' || f.geometry.type !== 'LineString') continue
    const anillo = alta.get(String(p.id_zona))
    const c = f.geometry.coordinates as Pt[]
    let m = 0
    for (let k = 0; k + 1 < c.length; k++) {
      const medio: Pt = [(c[k][0] + c[k + 1][0]) / 2, (c[k][1] + c[k + 1][1]) / 2]
      if (!anillo || dentro(medio, anillo)) m += distanciaM(c[k], c[k + 1])
    }
    const z = out.get(String(p.id_zona)) ?? { cauceAltaM: 0, altaHa: 0 }
    z.cauceAltaM += m
    out.set(String(p.id_zona), z)
  }
  return out
}

// ——— Ubicación sobre el mapa real de Barranquilla ———
/**
 * El sample es sintético: sus coordenadas no caen donde Barranquilla tiene esas amenazas (cauces rectos
 * sobre manzanas sin arroyo, zonas de ladera en plano, una zona en la ciénaga). Cada zona se traslada y,
 * si es de inundación, se gira para que su cauce siga un tramo real de arroyo del Distrito
 * (public/data/reto/ubicacion_barranquilla.json). Solo cambian las coordenadas: atributos, distancias,
 * puntajes y costos son los del sample.
 */
export interface UbicacionZona {
  id_zona: string
  /** Centro de la zona en el sample [lon, lat] */
  origen: Pt
  /** Centro de la zona en el mapa real [lon, lat] */
  destino: Pt
  giro_grados: number
  barrio_real?: string
  localidad_real?: string
  criterio?: string
}

/** Metros por grado a 11° N (los mismos que usó el cálculo de ubicaciones). */
const M_LON = 109300
const M_LAT = 110600

export function moverPunto(u: UbicacionZona, [lon, lat]: Pt): Pt {
  const a = (u.giro_grados * Math.PI) / 180
  const dx = (lon - u.origen[0]) * M_LON
  const dy = (lat - u.origen[1]) * M_LAT
  return [u.destino[0] + (dx * Math.cos(a) - dy * Math.sin(a)) / M_LON, u.destino[1] + (dx * Math.sin(a) + dy * Math.cos(a)) / M_LAT]
}

const redondear = ([lon, lat]: Pt): Pt => [Math.round(lon * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6]

/** Lleva inmuebles, zonas, eventos y estaciones al mapa real. Las zonas sin ubicación quedan como están. */
export function ubicarEnBarranquilla(
  ubic: UbicacionZona[],
  d: { data: Inmueble[]; geo: Geo; eventos: Fila[]; estaciones: Fila[] },
): { data: Inmueble[]; geo: Geo; eventos: Fila[]; estaciones: Fila[] } {
  const por = new Map(ubic.map((u) => [u.id_zona, u]))
  const mover = (id: string, p: Pt): Pt => {
    const u = por.get(id)
    return u ? redondear(moverPunto(u, p)) : p
  }
  const data = d.data.map((i) => {
    const id = i.reto?.id_zona
    if (!id || !por.has(id)) return i
    const [lon, lat] = mover(id, [i.lon, i.lat])
    return { ...i, lon, lat }
  })
  const geo: Geo = {
    ...d.geo,
    features: d.geo.features.map((f) => {
      const id = String(f.properties?.id_zona ?? '')
      if (!por.has(id)) return f
      const g = f.geometry
      if (g.type === 'Polygon') return { ...f, geometry: { ...g, coordinates: g.coordinates.map((r) => r.map((p) => mover(id, p as Pt))) } }
      if (g.type === 'LineString') return { ...f, geometry: { ...g, coordinates: g.coordinates.map((p) => mover(id, p as Pt)) } }
      if (g.type === 'Point') return { ...f, geometry: { ...g, coordinates: mover(id, g.coordinates as Pt) } }
      return f
    }),
  }
  const eventos = d.eventos.map((e) => {
    if (!por.has(e.id_zona)) return e
    const [lon, lat] = mover(e.id_zona, [Number(e.longitud), Number(e.latitud)])
    return { ...e, longitud: String(lon), latitud: String(lat) }
  })
  // Cada estación queda en el centro de las zonas que cubre, ya ubicadas
  const estaciones = d.estaciones.map((s) => {
    const us = String(s.zonas_cubiertas ?? '')
      .split(',')
      .map((z) => por.get(z.trim()))
      .filter((u): u is UbicacionZona => !!u)
    if (!us.length) return s
    const lon = us.reduce((a, u) => a + u.destino[0], 0) / us.length
    const lat = us.reduce((a, u) => a + u.destino[1], 0) / us.length
    return { ...s, longitud: lon.toFixed(6), latitud: lat.toFixed(6) }
  })
  return { data, geo, eventos, estaciones }
}

export interface DatosRetoCargados extends ResultadoLimpieza {
  zonas: ZonaReto[]
  geo: Geo
  areas: Geo
  geometria: Map<string, GeometriaZona>
  costos: Fila[]
  estaciones: Fila[]
  lluvia: Fila[]
}

const BASE = '/data/reto/'
async function texto(nombre: string): Promise<string> {
  const r = await fetch(BASE + nombre)
  if (!r.ok) throw new Error(`No se encontró ${nombre}`)
  return r.text()
}

/**
 * Carga pública del sample: inmuebles, zonas, eventos, lluvia, costos y el resumen agregado de hogares.
 * Las filas de hogares (teléfono, canal, autorización) solo se leen de Supabase con sesión de funcionario.
 */
export async function cargarReto(): Promise<DatosRetoCargados> {
  const [inm, res, geoTxt, ev, cos, est, llu] = await Promise.all(
    ['inmuebles.csv', 'hogares_resumen.csv', 'zonas_amenaza.geojson', 'eventos_historicos.csv', 'costos_referencia.csv', 'estaciones_lluvia.csv', 'lluvia_horaria_sep2026.csv'].map(texto),
  )
  const geoSample = JSON.parse(geoTxt) as Geo
  const zonas = zonasDeGeoJSON(geoSample)
  const eventosSample = parseCSV(ev)
  // Limpieza y modelo sobre los datos tal como vienen (las coordenadas no entran al puntaje)
  const limpio = limpiarReto(parseCSV(inm), resumenDesdeFilas(parseCSV(res)), zonas, eventosSample)
  // Después, solo para el mapa: cada zona en el lugar de Barranquilla que tiene esa misma amenaza
  const ubic = await fetch(BASE + 'ubicacion_barranquilla.json')
    .then((r) => (r.ok ? (r.json() as Promise<{ zonas: UbicacionZona[] }>) : { zonas: [] }))
    .catch(() => ({ zonas: [] as UbicacionZona[] }))
  const real = ubicarEnBarranquilla(ubic.zonas, { data: limpio.data, geo: geoSample, eventos: eventosSample, estaciones: parseCSV(est) })
  return {
    ...limpio,
    data: real.data,
    zonas,
    geo: real.geo,
    areas: areasDeZona(real.geo),
    // Metros de cauce y hectáreas sobre la geometría del sample: el costeo no cambia con la ubicación
    geometria: geometriaZonas(geoSample),
    costos: parseCSV(cos),
    estaciones: real.estaciones,
    lluvia: parseCSV(llu),
  }
}

/**
 * Aplica las visitas de campo (Supabase, tabla visitas): la más reciente de cada inmueble actualiza
 * estado estructural, material y fecha de visita, y quita la marca «sin dato» de lo que se midió.
 */
export function aplicarVisitas(data: Inmueble[], visitas: { id_inmueble: string; fecha: string; estado_estructural: string | null; material_predominante: string | null }[]): Inmueble[] {
  if (!visitas.length) return data
  const ultima = new Map<string, (typeof visitas)[number]>()
  for (const v of [...visitas].sort((a, b) => a.fecha.localeCompare(b.fecha))) ultima.set(v.id_inmueble, v)
  return data.map((i) => {
    const v = ultima.get(i.id)
    if (!v || !i.reto) return i
    const estado = (v.estado_estructural as DatosReto['estado']) ?? i.reto.estado
    const material = v.material_predominante ?? i.reto.material
    const imputado = i.reto.imputado.filter((c) => (c === 'estado' ? !v.estado_estructural : c === 'material' ? !v.material_predominante : true))
    return { ...i, reto: { ...i.reto, estado, material, imputado, ultima_visita: v.fecha } }
  })
}
