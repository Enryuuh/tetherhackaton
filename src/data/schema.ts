// Esquema interno: todo dataset (semilla, real u oficial) se normaliza a esto.

export type Amenaza = 'inundacion' | 'deslizamiento' | 'incendio' | 'ninguna'

export const AMENAZAS: Exclude<Amenaza, 'ninguna'>[] = ['inundacion', 'deslizamiento', 'incendio']

export const AMENAZA_LABEL: Record<Amenaza, string> = {
  inundacion: 'Inundación',
  deslizamiento: 'Deslizamiento',
  incendio: 'Incendio vegetal',
  ninguna: 'Sin amenaza',
}

export interface Inmueble {
  id: string
  lon: number
  lat: number
  barrio: string
  localidad: string
  amenaza_tipo: Amenaza
  /** Nivel de amenaza normalizado 0-1 */
  amenaza_nivel: number
  /** Vulnerabilidad del material constructivo 0-1 (1 = muy precario) */
  material: number
  pisos: number
  informal: boolean
  estrato: number
  hogares: number
  personas: number
  /** Índice de pobreza multidimensional 0-1 */
  ipm: number
  /** Fracción de personas dependientes (niños + adultos mayores) 0-1 */
  dependientes: number
  /** Trazabilidad: origen de cada variable (campos fuente_* del dataset, sin el prefijo) */
  fuentes?: Record<string, string>
  /** Contexto opcional: estado del arroyo que influye la manzana (zonificación del Distrito) */
  arroyo?: 'canalizado' | 'sin canalizar'
  /** Contraste opcional: nivel de las «Áreas en riesgo» oficiales del Distrito donde cae la manzana */
  riesgo_pot?: 'bajo' | 'medio' | 'alto' | 'muy alto' | 'ninguna'
  /** Zona de amenaza (sample del reto: «ZI-01 San Isidro - La Esperanza»). Si existe, el plan agrupa por zona y no por barrio. */
  zona?: string
  /** Variables detalladas del sample del reto (inmueble + sus hogares). Si existen, el modelo las usa en vez de los índices agregados. */
  reto?: DatosReto
}

/** Zona a la que pertenece el inmueble en el plan: la zona de amenaza si existe, si no el barrio. */
export const claveZona = (i: Pick<Inmueble, 'zona' | 'barrio'>) => i.zona ?? i.barrio

export type NivelAmenazaTexto = 'alta' | 'media' | 'baja'

/** Lo que trae el sample del reto por inmueble, ya limpio (ver src/data/reto.ts). */
export interface DatosReto {
  id_zona: string
  nombre_zona: string
  nivel_amenaza: NivelAmenazaTexto
  fuente_amenaza: string
  distancia_cauce_m: number | null
  distancia_vegetacion_m: number | null
  pendiente_pct: number
  /** Texto original; null si venía vacío */
  material: string | null
  estado: 'Bueno' | 'Regular' | 'Malo' | null
  alcantarillado: boolean
  /** Solo zonas de deslizamiento; null si no aplica */
  muro: boolean | null
  eventos_previos: number
  fecha_ultimo_evento: string | null
  anio_construccion: number
  /** Última visita técnica; null = nunca visitado */
  ultima_visita: string | null
  uso: string
  menores_5: number
  adultos_mayores: number
  discapacidad: number
  /** Vulnerabilidad media por grupo SISBÉN de sus hogares (A=1, B=0,7, C=0,4, D=0,1, sin encuesta=0,6) */
  sisben: number
  /** Hogares en grupo SISBÉN A (pobreza extrema) */
  hogares_sisben_a: number
  /** Fracción de hogares en posesión sin título o en arriendo */
  tenencia_insegura: number
  /** Hogares que autorizaron mensajes (acepta_notificaciones = True, Ley 1581 de 2012) */
  hogares_notificables: number
  /** Hogares notificables por canal preferido */
  canales: Record<string, number>
  /** Eventos de emergencia registrados en su zona entre 2015 y 2026 */
  eventos_zona: number
  /** Campos que venían vacíos y se completaron con un valor conservador */
  imputado: string[]
  /** Construida en 2026 dentro de zona de amenaza */
  construccion_nueva: boolean
  /** Vías de referencia (ej. «Calle 60», «Carrera 28») sin número de puerta, para consulta ciudadana */
  vias?: string[]
}

export type Nivel = 'bajo' | 'medio' | 'alto' | 'critico'
export const NIVELES: Nivel[] = ['bajo', 'medio', 'alto', 'critico']
export const NIVEL_LABEL: Record<Nivel, string> = {
  bajo: 'Bajo',
  medio: 'Medio',
  alto: 'Alto',
  critico: 'Crítico',
}
export const NIVEL_COLOR: Record<Nivel, string> = {
  bajo: '#2dd4a7',
  medio: '#facc15',
  alto: '#fb923c',
  critico: '#ef4444',
}

export type Medida = 'reubicar' | 'mitigar' | 'comunicar' | 'vigilar'
export const MEDIDA_LABEL: Record<Medida, string> = {
  reubicar: 'Reubicar',
  mitigar: 'Mitigar',
  comunicar: 'Comunicar',
  vigilar: 'Vigilar',
}
export const MEDIDA_COLOR: Record<Medida, string> = {
  reubicar: '#ef4444',
  mitigar: '#fb923c',
  comunicar: '#38bdf8',
  vigilar: '#94a3b8',
}
