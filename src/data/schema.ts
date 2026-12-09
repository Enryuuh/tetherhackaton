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
