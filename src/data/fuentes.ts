// Trazabilidad: traduce los códigos fuente_* del pipeline a texto legible y a su tipo
// (dato oficial, dato abierto, estimación). El detalle completo está en /data/real/FUENTES.md.

export type TipoFuente = 'oficial' | 'abierto' | 'estimado'

export interface FuenteLegible {
  texto: string
  tipo: TipoFuente
}

/** Variable del esquema → etiqueta del campo fuente_* (en el orden en que se muestran). */
export const VARIABLES_FUENTE: [clave: string, etiqueta: string][] = [
  ['amenaza', 'Amenaza'],
  ['hogares_personas', 'Hogares y personas'],
  ['estrato', 'Estrato'],
  ['ipm', 'Pobreza (IPM)'],
  ['dependientes', 'Niños y mayores'],
  ['material', 'Material'],
  ['informal', 'Informalidad'],
  ['pisos', 'Pisos'],
  ['barrio', 'Barrio'],
  ['geometria', 'Ubicación'],
]

const CODIGOS: Record<string, FuenteLegible> = {
  'POT-U11-miciudad': { texto: 'Mapa oficial de amenaza por inundación del POT (U-11, Decreto 0893/2024)', tipo: 'oficial' },
  'POT-U10-miciudad': { texto: 'Mapa oficial de remoción en masa del POT (U-10, Decreto 0893/2024)', tipo: 'oficial' },
  'FIRMS+ESA-WorldCover': { texto: 'Focos de calor NASA FIRMS 2001–2025 y vegetación ESA WorldCover 2021', tipo: 'abierto' },
  'OSM-waterway+COP-DEM30': { texto: 'Drenajes de OpenStreetMap y relieve Copernicus DEM 30 m', tipo: 'abierto' },
  'COP-DEM30-pendiente': { texto: 'Pendiente del relieve Copernicus DEM 30 m', tipo: 'abierto' },
  'DANE-CNPV2018-mz': { texto: 'Censo DANE 2018, dato de esta manzana', tipo: 'oficial' },
  'DANE-CNPV2018-mediana-barrio': { texto: 'Censo DANE 2018, mediana del barrio (la manzana no tenía el dato)', tipo: 'estimado' },
  'DANE-IPM2018-mz': { texto: 'IPM del DANE para esta manzana (censo 2018)', tipo: 'oficial' },
  'DANE-IPM2018-mediana-barrio': { texto: 'IPM del DANE, mediana del barrio (la manzana no tenía el dato)', tipo: 'estimado' },
  'DANE-MGN2018-mz': { texto: 'Centroide oficial de la manzana (Marco Geoestadístico DANE 2018)', tipo: 'oficial' },
  'POT-U17': { texto: 'Barrio oficial del POT (capa U-17) que contiene la manzana', tipo: 'oficial' },
  'POT-U17-cercano': { texto: 'Barrio oficial del POT más cercano (la manzana no cae dentro de ninguno)', tipo: 'estimado' },
  'OSM-admin9': { texto: 'Polígono de barrio de OpenStreetMap', tipo: 'abierto' },
  'OSM-place-nodo': { texto: 'Nombre de barrio más cercano en OpenStreetMap', tipo: 'estimado' },
  'OSM-admin9-cercano': { texto: 'Polígono de barrio de OpenStreetMap más cercano', tipo: 'estimado' },
  'OSM-building:levels': { texto: 'Pisos etiquetados en los edificios de OpenStreetMap', tipo: 'abierto' },
  'proxy-DANE-tipo-vivienda': { texto: 'Estimado por tipo de vivienda del censo (casa / apartamento)', tipo: 'estimado' },
  'proxy-CNPV+IPM+OSM': { texto: 'Estimado con estrato, IPM, servicios y edificios precarios (el censo no publica material por manzana)', tipo: 'estimado' },
  'proxy-CNPV-servicios': { texto: 'Estimado: estrato bajo con carencia de acueducto o alcantarillado, o vivienda precaria', tipo: 'estimado' },
}

export function fuenteLegible(codigo: string): FuenteLegible {
  if (CODIGOS[codigo]) return CODIGOS[codigo]
  if (codigo.startsWith('COP-DEM30+OSM+FIRMS')) return { texto: 'Ninguna amenaza supera el umbral en relieve, drenajes y focos de calor', tipo: 'abierto' }
  if (codigo.startsWith('proxy')) return { texto: `Estimado (${codigo})`, tipo: 'estimado' }
  return { texto: codigo, tipo: 'abierto' }
}

export const TIPO_FUENTE_LABEL: Record<TipoFuente, string> = {
  oficial: 'Oficial',
  abierto: 'Dato abierto',
  estimado: 'Estimado',
}

/** Código DANE de 22 dígitos dentro del id «MZ-…», o null si el inmueble no es una manzana DANE. */
export function codigoDane(id: string): string | null {
  const m = /^MZ-(\d{22})$/.exec(id)
  return m ? m[1] : null
}
