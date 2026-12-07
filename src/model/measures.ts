import type { Amenaza, Medida } from '../data/schema'
import type { Factores } from './risk'

/**
 * Efecto declarado de cada medida sobre los factores del riesgo.
 * Son supuestos explícitos y editables: se muestran en la UI.
 */
export const REDUCCION_AMENAZA_MITIGAR: Record<Exclude<Amenaza, 'ninguna'>, number> = {
  inundacion: 0.55, // canalización / limpieza de arroyo, elevación de pisos
  deslizamiento: 0.45, // muros de contención, drenajes, revegetalización
  incendio: 0.6, // limpieza de lotes, franjas cortafuego
}
export const REDUCCION_VF_MITIGAR = 0.15 // refuerzo estructural asociado
export const REDUCCION_VS_COMUNICAR = 0.4 // alerta temprana, simulacros, plan comunitario
export const REDUCCION_REUBICAR = 0.95 // la familia sale; el lote pasa a zona de protección

/**
 * Costo referencial POR HOGAR, millones de COP (supuesto para ordenar, no presupuesto oficial).
 * Un inmueble puede tener varios hogares (en los datos reales cada punto es una manzana censal).
 * - reubicar: vivienda de interés social + traslado (~150 SMMLV)
 * - mitigar: obra colectiva (canalización, muros, cortafuegos) prorrateada por hogar beneficiado
 * - comunicar: alerta temprana, simulacros y plan comunitario por hogar
 */
export const COSTO_UNITARIO: Record<Medida, number> = {
  reubicar: 180,
  mitigar: 6,
  comunicar: 0.15,
  vigilar: 0.02,
}

export const ACCION_MITIGAR: Record<Exclude<Amenaza, 'ninguna'>, string> = {
  inundacion: 'canalización y limpieza del arroyo, elevación de viviendas',
  deslizamiento: 'muros de contención, drenajes y manejo de aguas en la ladera',
  incendio: 'limpieza de lotes con vegetación y franjas cortafuego',
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

export function aplicarMedida(f: Factores, medida: Medida, tipo: Amenaza): Factores {
  if (tipo === 'ninguna') return f
  switch (medida) {
    case 'reubicar':
      return { ...f, A: clamp01(f.A * (1 - REDUCCION_REUBICAR)) }
    case 'mitigar':
      return {
        ...f,
        A: clamp01(f.A * (1 - REDUCCION_AMENAZA_MITIGAR[tipo])),
        Vf: clamp01(f.Vf * (1 - REDUCCION_VF_MITIGAR)),
      }
    case 'comunicar':
      return { ...f, Vs: clamp01(f.Vs * (1 - REDUCCION_VS_COMUNICAR)) }
    case 'vigilar':
      return f
  }
}

export interface ResumenZona {
  amenazaDominante: Amenaza
  A: number
  Vf: number
  Vs: number
  informal: number
  fraccionCritica: number
  pesoFisica: number
}

export interface Decision {
  medida: Medida
  razon: string
}

const pct = (x: number) => `${Math.round(x * 100)}%`

/** Regla explicable de selección de medida a nivel de zona. */
export function decidirMedida(z: ResumenZona): Decision {
  const { A, Vf, Vs, informal, amenazaDominante: tipo, fraccionCritica, pesoFisica } = z
  if (tipo === 'ninguna' || A < 0.3) {
    return { medida: 'vigilar', razon: `Amenaza baja (A=${A.toFixed(2)}): monitoreo periódico.` }
  }
  if (tipo === 'deslizamiento' && A >= 0.7 && (informal >= 0.35 || fraccionCritica >= 0.3)) {
    return {
      medida: 'reubicar',
      razon: `Amenaza muy alta por deslizamiento (A=${A.toFixed(2)}) con ${pct(informal)} de ocupación informal: una obra no garantiza la seguridad, se reubican los inmuebles críticos y el resto se mitiga.`,
    }
  }
  if (tipo === 'inundacion' && A >= 0.85 && informal >= 0.5) {
    return {
      medida: 'reubicar',
      razon: `Viviendas informales sobre el cauce o la ribera (A=${A.toFixed(2)}, ${pct(informal)} informal): se reubican los inmuebles críticos y el resto se mitiga.`,
    }
  }
  if (A >= 0.55) {
    const t = tipo as Exclude<Amenaza, 'ninguna'>
    const motivo =
      pesoFisica * Vf >= (1 - pesoFisica) * Vs
        ? `la vulnerabilidad física (${Vf.toFixed(2)}) es la que más pesa`
        : `aunque la vulnerabilidad social (${Vs.toFixed(2)}) pesa más, la amenaza es alta y debe bajarse en la fuente`
    return {
      medida: 'mitigar',
      razon: `Amenaza alta (A=${A.toFixed(2)}) y ${motivo}: ${ACCION_MITIGAR[t]}.`,
    }
  }
  if (Vs >= Vf || Vs >= 0.45) {
    return {
      medida: 'comunicar',
      razon: `Amenaza media (A=${A.toFixed(2)}) con vulnerabilidad social alta (${Vs.toFixed(2)}): alerta temprana, simulacros y plan comunitario de gestión del riesgo.`,
    }
  }
  return {
    medida: 'vigilar',
    razon: `Amenaza media (A=${A.toFixed(2)}) con vulnerabilidades moderadas: seguimiento y revisión en la próxima temporada.`,
  }
}
