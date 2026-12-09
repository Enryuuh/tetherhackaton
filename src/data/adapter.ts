import type { Amenaza, Inmueble } from './schema'

/**
 * Adapter: lleva cualquier GeoJSON/CSV al esquema interno.
 * Para un dataset nuevo basta con agregar alias de columnas o un mapeo explícito.
 */
export type Campo = Exclude<keyof Inmueble, 'lon' | 'lat' | 'fuentes' | 'arroyo' | 'riesgo_pot' | 'zona' | 'reto'>

export const ALIAS: Record<Campo | 'lon' | 'lat', string[]> = {
  id: ['id', 'ID', 'cod_predio', 'codigo', 'objectid', 'OBJECTID', 'fid'],
  lon: ['lon', 'lng', 'longitud', 'x', 'LONGITUD'],
  lat: ['lat', 'latitud', 'y', 'LATITUD'],
  barrio: ['barrio', 'BARRIO', 'nom_barrio', 'NOMBRE_BARRIO', 'nombre_barrio'],
  localidad: ['localidad', 'LOCALIDAD', 'nom_localidad'],
  amenaza_tipo: ['amenaza_tipo', 'tipo_amenaza', 'amenaza', 'AMENAZA'],
  amenaza_nivel: ['amenaza_nivel', 'nivel_amenaza', 'NIVEL_AMENAZA', 'amenaza_valor'],
  material: ['material', 'vuln_material', 'material_paredes'],
  pisos: ['pisos', 'num_pisos', 'NUMERO_PISOS', 'n_pisos'],
  informal: ['informal', 'ocupacion_informal', 'asentamiento_informal'],
  estrato: ['estrato', 'ESTRATO'],
  hogares: ['hogares', 'num_hogares', 'HOGARES'],
  personas: ['personas', 'num_personas', 'PERSONAS', 'poblacion'],
  ipm: ['ipm', 'IPM', 'nbi', 'NBI', 'pobreza'],
  dependientes: ['dependientes', 'frac_dependientes', 'dependencia'],
}

export type Mapeo = Partial<Record<Campo | 'lon' | 'lat', string>>

type Fila = Record<string, unknown>

function pick(row: Fila, campo: Campo | 'lon' | 'lat', mapeo: Mapeo): unknown {
  const explicit = mapeo[campo]
  if (explicit && explicit in row) return row[explicit]
  for (const a of ALIAS[campo]) if (a in row) return row[a]
  return undefined
}

const num = (v: unknown, def: number) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : def
}

/** Acepta 0-1, 0-100 o etiquetas tipo "Alta". */
export function normalizarNivel(v: unknown): number {
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase()
    const tabla: Record<string, number> = { 'muy alta': 0.95, alta: 0.8, media: 0.55, moderada: 0.55, baja: 0.25, 'muy baja': 0.1 }
    if (s in tabla) return tabla[s]
  }
  const n = num(v, 0)
  return n > 1 ? Math.min(n / 100, 1) : Math.max(n, 0)
}

export function normalizarAmenaza(v: unknown): Amenaza {
  const s = String(v ?? '').toLowerCase()
  if (s.includes('inund') || s.includes('avenida') || s.includes('arroyo')) return 'inundacion'
  if (s.includes('desliz') || s.includes('remoc') || s.includes('masa')) return 'deslizamiento'
  if (s.includes('incend') || s.includes('fuego') || s.includes('vegetal')) return 'incendio'
  return 'ninguna'
}

const bool = (v: unknown) => v === true || v === 1 || ['1', 'si', 'sí', 'true', 's'].includes(String(v ?? '').toLowerCase())

/** Campos fuente_* del dataset → { variable: código }, o undefined si no trae ninguno. */
function fuentesDe(row: Fila): Record<string, string> | undefined {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(row)) if (k.startsWith('fuente_') && v != null && v !== '') out[k.slice(7)] = String(v)
  return Object.keys(out).length ? out : undefined
}

export function filaAInmueble(row: Fila, lon: number, lat: number, idx: number, mapeo: Mapeo = {}): Inmueble {
  const hogares = Math.max(1, Math.round(num(pick(row, 'hogares', mapeo), 1)))
  const fuentes = fuentesDe(row)
  const arroyo = String(row.arroyo ?? '').toLowerCase()
  const riesgoPot = String(row.riesgo_pot ?? '').toLowerCase()
  return {
    ...(fuentes ? { fuentes } : {}),
    ...(arroyo === 'canalizado' || arroyo === 'sin canalizar' ? { arroyo: arroyo as Inmueble['arroyo'] } : {}),
    ...(['bajo', 'medio', 'alto', 'muy alto', 'ninguna'].includes(riesgoPot) ? { riesgo_pot: riesgoPot as Inmueble['riesgo_pot'] } : {}),
    id: String(pick(row, 'id', mapeo) ?? `i${idx}`),
    lon,
    lat,
    barrio: String(pick(row, 'barrio', mapeo) ?? 'Sin barrio'),
    localidad: String(pick(row, 'localidad', mapeo) ?? 'Sin localidad'),
    amenaza_tipo: normalizarAmenaza(pick(row, 'amenaza_tipo', mapeo)),
    amenaza_nivel: normalizarNivel(pick(row, 'amenaza_nivel', mapeo)),
    material: normalizarNivel(pick(row, 'material', mapeo) ?? 0.5),
    pisos: Math.max(1, Math.round(num(pick(row, 'pisos', mapeo), 1))),
    informal: bool(pick(row, 'informal', mapeo)),
    estrato: Math.min(6, Math.max(1, Math.round(num(pick(row, 'estrato', mapeo), 2)))),
    hogares,
    personas: Math.max(1, Math.round(num(pick(row, 'personas', mapeo), hogares * 3.3))),
    ipm: normalizarNivel(pick(row, 'ipm', mapeo) ?? 0.3),
    dependientes: normalizarNivel(pick(row, 'dependientes', mapeo) ?? 0.35),
  }
}

type Pos = number[]
/** Centroide simple (promedio de vértices) para Point/Polygon/MultiPolygon. */
export function centroide(geom: { type: string; coordinates: unknown } | null): [number, number] | null {
  if (!geom) return null
  const pts: Pos[] = []
  const walk = (c: unknown) => {
    if (Array.isArray(c) && typeof c[0] === 'number') pts.push(c as Pos)
    else if (Array.isArray(c)) c.forEach(walk)
  }
  if (geom.type === 'Point') return geom.coordinates as [number, number]
  if (geom.type === 'Polygon') walk((geom.coordinates as unknown[])[0])
  else walk(geom.coordinates)
  if (!pts.length) return null
  return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]
}

interface FeatureCollection {
  type: 'FeatureCollection'
  features: { geometry: { type: string; coordinates: unknown } | null; properties: Fila | null }[]
}

export function desdeGeoJSON(fc: FeatureCollection, mapeo: Mapeo = {}): Inmueble[] {
  const out: Inmueble[] = []
  fc.features.forEach((f, k) => {
    const c = centroide(f.geometry)
    if (!c) return
    out.push(filaAInmueble(f.properties ?? {}, c[0], c[1], k, mapeo))
  })
  return out
}

/** CSV simple (separador , o ;) con columnas lat/lon. */
export function desdeCSV(texto: string, mapeo: Mapeo = {}): Inmueble[] {
  const lineas = texto.split(/\r?\n/).filter((l) => l.trim())
  if (lineas.length < 2) return []
  const sep = lineas[0].includes(';') ? ';' : ','
  const cab = lineas[0].split(sep).map((s) => s.trim().replace(/^"|"$/g, ''))
  const out: Inmueble[] = []
  lineas.slice(1).forEach((l, k) => {
    const vals = l.split(sep).map((s) => s.trim().replace(/^"|"$/g, ''))
    const row: Fila = Object.fromEntries(cab.map((c, j) => [c, vals[j]]))
    const lon = num(pick(row, 'lon', mapeo), NaN)
    const lat = num(pick(row, 'lat', mapeo), NaN)
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return
    out.push(filaAInmueble(row, lon, lat, k, mapeo))
  })
  return out
}

export async function cargarArchivo(file: File): Promise<Inmueble[]> {
  const texto = await file.text()
  if (file.name.toLowerCase().endsWith('.csv')) return desdeCSV(texto)
  return desdeGeoJSON(JSON.parse(texto))
}

/** Intenta datos reales; si no existen, usa la semilla. */
export async function cargarDatos(): Promise<{ data: Inmueble[]; fuente: 'real' | 'semilla' }> {
  for (const [url, fuente] of [
    ['/data/real/inmuebles.geojson', 'real'],
    ['/data/seed/inmuebles.geojson', 'semilla'],
  ] as const) {
    try {
      const r = await fetch(url)
      if (!r.ok) continue
      const texto = await r.text()
      if (texto.trimStart().startsWith('<')) continue // fallback SPA (index.html)
      const data = desdeGeoJSON(JSON.parse(texto))
      if (data.length) return { data, fuente }
    } catch {
      /* siguiente fuente */
    }
  }
  return { data: [], fuente: 'semilla' }
}
