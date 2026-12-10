import type { Fila } from './reto'

/**
 * Importación de datos nuevos (escalabilidad): un archivo de otra fuente (catastro, fichas de visita, otro municipio)
 * con columnas distintas se mapea al formato del sample, se normaliza y se fusiona con lo existente SIN conflicto
 * silencioso. Listo para usar, no está conectado a la interfaz todavía (ver docs/importacion-datos.md).
 *
 * Papel de la IA (QVAC, local): solo PROPONE qué columna de origen corresponde a qué campo. Nunca toca los valores.
 * La propuesta se valida aquí de forma determinista (campos conocidos, sin duplicados) y la limpieza y la fusión son
 * reglas fijas y auditables. Después, el resultado pasa por limpiarReto() como cualquier carga.
 */

/** Campos de inmuebles.csv del sample y sinónimos frecuentes en otras fuentes */
export const CAMPOS_INMUEBLE: Record<string, string[]> = {
  id_inmueble: ['id', 'id_predio', 'codigo', 'inmueble', 'id_vivienda'],
  codigo_predial: ['predial', 'cod_predial', 'numero_predial', 'chip', 'referencia_catastral'],
  direccion_aprox: ['direccion', 'dir', 'address'],
  barrio: ['nombre_barrio', 'sector', 'vecindario'],
  localidad: ['comuna', 'distrito', 'upz'],
  latitud: ['lat', 'y', 'latitude'],
  longitud: ['lon', 'lng', 'long', 'x', 'longitude'],
  id_zona: ['zona', 'zona_amenaza', 'cod_zona'],
  tipo_amenaza: ['amenaza', 'fenomeno', 'tipo_riesgo'],
  nivel_amenaza: ['nivel', 'categoria_amenaza', 'grado_amenaza'],
  distancia_cauce_m: ['dist_cauce', 'distancia_arroyo', 'dist_rio'],
  distancia_vegetacion_m: ['dist_vegetacion', 'distancia_bosque'],
  pendiente_terreno_pct: ['pendiente', 'slope', 'inclinacion'],
  uso: ['uso_suelo', 'destino'],
  estrato: ['estrato_socioeconomico', 'nivel_socioeconomico'],
  tipo_ocupacion: ['ocupacion', 'formalidad', 'tenencia_predio'],
  material_predominante: ['material', 'material_muros', 'tipo_construccion'],
  num_pisos: ['pisos', 'niveles'],
  anio_construccion_aprox: ['anio_construccion', 'ano_construccion', 'year_built'],
  estado_estructural: ['estado', 'condicion', 'estado_vivienda'],
  area_construida_m2: ['area', 'area_m2', 'area_construida'],
  tiene_alcantarillado: ['alcantarillado', 'drenaje'],
  tiene_muro_contencion: ['muro', 'muro_contencion'],
  eventos_previos: ['eventos', 'emergencias_previas', 'n_eventos'],
  fecha_ultimo_evento: ['ultimo_evento'],
  num_hogares: ['hogares', 'n_hogares'],
  num_personas: ['personas', 'habitantes', 'n_personas'],
  menores_5: ['ninos_menores_5', 'menores'],
  adultos_mayores: ['mayores_60', 'adulto_mayor'],
  personas_discapacidad: ['discapacidad'],
  avaluo_catastral_cop: ['avaluo', 'valor_catastral'],
  fecha_ultima_visita: ['ultima_visita', 'fecha_visita'],
}

/** Campos sin los cuales una fila no se puede ubicar ni evaluar */
export const OBLIGATORIOS = ['id_inmueble', 'latitud', 'longitud', 'tipo_amenaza', 'nivel_amenaza']

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

export interface PerfilColumna {
  columna: string
  ejemplos: string[]
  vacios: number
  tipo: 'numero' | 'fecha' | 'booleano' | 'texto'
}

/** Perfil de cada columna (lo que ve la IA para proponer el mapeo: nombre, 3 ejemplos y tipo; nunca la tabla completa) */
export function perfilar(filas: Fila[]): PerfilColumna[] {
  const cols = filas.length ? Object.keys(filas[0]) : []
  return cols.map((c) => {
    const vals = filas.map((f) => (f[c] ?? '').trim())
    const llenos = vals.filter(Boolean)
    const tipo: PerfilColumna['tipo'] =
      llenos.length && llenos.every((v) => /^-?\d+([.,]\d+)?$/.test(v))
        ? 'numero'
        : llenos.length && llenos.every((v) => /^\d{4}-\d{2}-\d{2}/.test(v))
          ? 'fecha'
          : llenos.length && llenos.every((v) => /^(si|sí|no|true|false|1|0|s|n)$/i.test(v))
            ? 'booleano'
            : 'texto'
    return { columna: c, ejemplos: [...new Set(llenos)].slice(0, 3), vacios: vals.length - llenos.length, tipo }
  })
}

export type Mapeo = Record<string, string>

/** Mapeo sin IA: nombre exacto o sinónimo conocido. Es el respaldo si QVAC no está disponible. */
export function sugerirMapeo(columnas: string[]): Mapeo {
  const m: Mapeo = {}
  const usados = new Set<string>()
  for (const c of columnas) {
    const n = norm(c)
    const destino = Object.entries(CAMPOS_INMUEBLE).find(([campo, sin]) => !usados.has(campo) && (campo === n || sin.includes(n)))?.[0]
    if (destino) {
      m[c] = destino
      usados.add(destino)
    }
  }
  return m
}

/** Mensajes para pedirle a QVAC el mapeo de columnas (solo perfil, sin datos personales). */
export function promptMapeoIA(perfil: PerfilColumna[]): { role: 'system' | 'user'; content: string }[] {
  return [
    {
      role: 'system',
      content:
        'Eres un asistente de datos. Relaciona columnas de un archivo con los campos de destino. Responde SOLO un objeto JSON {"columna_origen": "campo_destino"}. Usa únicamente campos de la lista. Si no estás seguro de una columna, omítela. No inventes campos. /no_think',
    },
    {
      role: 'user',
      content: `Campos de destino: ${Object.keys(CAMPOS_INMUEBLE).join(', ')}\nColumnas del archivo:\n${perfil
        .map((p) => `- ${p.columna} (${p.tipo}; ejemplos: ${p.ejemplos.join(' | ') || 'vacía'})`)
        .join('\n')}`,
    },
  ]
}

/**
 * Valida la respuesta de la IA: extrae el JSON, descarta columnas que no existen, campos de destino desconocidos y
 * destinos repetidos. Lo que la IA no resuelve se completa con el mapeo por sinónimos.
 */
export function validarMapeoIA(respuesta: string, columnas: string[]): { mapeo: Mapeo; descartados: string[] } {
  const descartados: string[] = []
  let propuesto: Record<string, unknown> = {}
  const json = respuesta.match(/\{[\s\S]*\}/)?.[0]
  try {
    propuesto = json ? JSON.parse(json) : {}
  } catch {
    descartados.push('respuesta no es JSON válido')
  }
  const mapeo: Mapeo = {}
  const usados = new Set<string>()
  for (const [orig, dest] of Object.entries(propuesto)) {
    if (!columnas.includes(orig)) descartados.push(`${orig}: columna inexistente`)
    else if (typeof dest !== 'string' || !(dest in CAMPOS_INMUEBLE)) descartados.push(`${orig} → ${String(dest)}: campo desconocido`)
    else if (usados.has(dest)) descartados.push(`${orig} → ${dest}: destino repetido`)
    else {
      mapeo[orig] = dest
      usados.add(dest)
    }
  }
  for (const [orig, dest] of Object.entries(sugerirMapeo(columnas.filter((c) => !(c in mapeo))))) if (!usados.has(dest)) mapeo[orig] = dest
  return { mapeo, descartados }
}

const AMENAZA: Record<string, string> = { inundacion: 'inundacion', desbordamiento: 'inundacion', deslizamiento: 'deslizamiento', remocion_en_masa: 'deslizamiento', remocion: 'deslizamiento', incendio: 'incendio_forestal', incendio_forestal: 'incendio_forestal', incendio_cobertura_vegetal: 'incendio_forestal' }
const NIVEL: Record<string, string> = { alta: 'alta', alto: 'alta', media: 'media', medio: 'media', moderada: 'media', baja: 'baja', bajo: 'baja' }
const BOOL_SI = /^(si|sí|true|1|s|yes)$/i

/** Aplica el mapeo y normaliza valores al formato del sample (coma decimal, sí/no, sinónimos de amenaza y nivel). */
export function aplicarMapeo(filas: Fila[], mapeo: Mapeo): { filas: Fila[]; rechazadas: { fila: number; motivo: string }[] } {
  const out: Fila[] = []
  const rechazadas: { fila: number; motivo: string }[] = []
  filas.forEach((f, k) => {
    const r: Fila = {}
    for (const [orig, dest] of Object.entries(mapeo)) r[dest] = (f[orig] ?? '').trim()
    for (const c of ['latitud', 'longitud', 'distancia_cauce_m', 'distancia_vegetacion_m', 'pendiente_terreno_pct', 'area_construida_m2']) if (r[c]) r[c] = r[c].replace(',', '.')
    if (r.tipo_amenaza) r.tipo_amenaza = AMENAZA[norm(r.tipo_amenaza)] ?? r.tipo_amenaza
    if (r.nivel_amenaza) r.nivel_amenaza = NIVEL[norm(r.nivel_amenaza)] ?? r.nivel_amenaza
    for (const c of ['tiene_alcantarillado', 'tiene_muro_contencion']) if (r[c]) r[c] = BOOL_SI.test(r[c]) ? 'True' : 'False'
    const falta = OBLIGATORIOS.filter((c) => !r[c])
    if (falta.length) rechazadas.push({ fila: k + 2, motivo: `faltan ${falta.join(', ')}` })
    else if (!Number.isFinite(+r.latitud) || !Number.isFinite(+r.longitud)) rechazadas.push({ fila: k + 2, motivo: 'coordenadas no numéricas' })
    else if (!['inundacion', 'deslizamiento', 'incendio_forestal'].includes(r.tipo_amenaza)) rechazadas.push({ fila: k + 2, motivo: `amenaza desconocida «${r.tipo_amenaza}»` })
    else out.push(r)
  })
  return { filas: out, rechazadas }
}

export interface Conflicto {
  id_inmueble: string
  campo: string
  actual: string
  nuevo: string
  elegido: 'actual' | 'nuevo'
  regla: string
}

export interface ResultadoFusion {
  filas: Fila[]
  agregados: number
  actualizados: number
  sinCambios: number
  conflictos: Conflicto[]
}

/**
 * Fusiona sin conflicto silencioso. Llave: id_inmueble (o código predial si el id no coincide).
 * - Inmueble nuevo → se agrega.
 * - Campo vacío en uno de los dos → se completa con el que tiene dato.
 * - Valores distintos → gana el registro con la visita técnica más reciente (fecha_ultima_visita); si no se puede
 *   decidir, se conserva el actual. Cada caso queda en `conflictos` para revisión del funcionario.
 */
export function fusionar(actuales: Fila[], nuevas: Fila[]): ResultadoFusion {
  const filas = actuales.map((f) => ({ ...f }))
  const porId = new Map(filas.map((f, k) => [f.id_inmueble, k]))
  const porPredial = new Map(filas.filter((f) => f.codigo_predial).map((f, k) => [f.codigo_predial, k]))
  const conflictos: Conflicto[] = []
  let agregados = 0
  let actualizados = 0
  let sinCambios = 0
  for (const n of nuevas) {
    const k = porId.get(n.id_inmueble) ?? (n.codigo_predial ? porPredial.get(n.codigo_predial) : undefined)
    if (k == null) {
      porId.set(n.id_inmueble, filas.length)
      filas.push({ ...n })
      agregados++
      continue
    }
    const a = filas[k]
    const nuevoMasReciente = (n.fecha_ultima_visita ?? '') > (a.fecha_ultima_visita ?? '')
    let cambio = false
    for (const [campo, v] of Object.entries(n)) {
      if (campo === 'id_inmueble' || !v) continue
      const actual = a[campo] ?? ''
      if (!actual) {
        a[campo] = v
        cambio = true
      } else if (actual !== v) {
        const elegido = nuevoMasReciente ? 'nuevo' : 'actual'
        conflictos.push({ id_inmueble: a.id_inmueble, campo, actual, nuevo: v, elegido, regla: nuevoMasReciente ? 'visita técnica más reciente' : 'sin fecha más reciente: se conserva el actual' })
        if (elegido === 'nuevo') {
          a[campo] = v
          cambio = true
        }
      }
    }
    if (cambio) actualizados++
    else sinCambios++
  }
  return { filas, agregados, actualizados, sinCambios, conflictos }
}
