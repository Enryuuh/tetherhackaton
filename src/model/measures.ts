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
 * - reubicar: vivienda de interés social + traslado. Por verificar: el tope VIS en Barranquilla es 150 SMMLV
 *   (Decreto 1467 de 2019) = $262,6 M con el SMMLV 2026 de $1.750.905 (Decreto 1469 de 2025); 180 está por debajo.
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
  /** Fracción de manzanas expuestas a inundación cuyo arroyo ya está canalizado (0–1, opcional) */
  canalizado?: number
  /** Fracción de manzanas expuestas a inundación cuyo arroyo sigue sin canalizar (0–1, opcional) */
  sinCanalizar?: number
}

export interface Decision {
  medida: Medida
  razon: string
}

const pct = (x: number) => `${Math.round(x * 100)}%`

/** Palabra para el nivel de la amenaza (0–1), para que la razón se lea sin números. */
export function palabraAmenaza(A: number): string {
  if (A >= 0.75) return 'muy alta'
  if (A >= 0.55) return 'alta'
  if (A >= 0.3) return 'media'
  return 'baja'
}

const DE_AMENAZA: Record<Exclude<Amenaza, 'ninguna'>, string> = {
  inundacion: 'inundación por arroyos',
  deslizamiento: 'deslizamiento en ladera',
  incendio: 'incendio de vegetación',
}

/**
 * Regla explicable de selección de medida a nivel de zona.
 * La razón va en lenguaje simple (para el jurado y la comunidad); los números quedan en el panel de zona.
 */
export function decidirMedida(z: ResumenZona): Decision {
  const { A, Vf, Vs, informal, amenazaDominante: tipo, fraccionCritica, pesoFisica, canalizado = 0, sinCanalizar = 0 } = z
  if (tipo === 'ninguna') {
    return { medida: 'vigilar', razon: 'No tiene amenaza importante registrada: basta con monitoreo periódico.' }
  }
  const de = DE_AMENAZA[tipo]
  if (A < 0.3) {
    return { medida: 'vigilar', razon: `La amenaza de ${de} es baja: basta con monitoreo periódico y revisarla en la próxima temporada de lluvias.` }
  }
  // Ladera muy inestable con informalidad o críticos, o ladera alta con más de la mitad de viviendas informales
  if (tipo === 'deslizamiento' && ((A >= 0.7 && (informal >= 0.35 || fraccionCritica >= 0.3)) || (A >= 0.6 && informal >= 0.5))) {
    const por = informal >= 0.35 ? `${pct(informal)} de las viviendas son informales` : `${pct(fraccionCritica)} de las viviendas están en riesgo crítico`
    return {
      medida: 'reubicar',
      razon: `Ladera ${A >= 0.7 ? 'muy inestable' : 'inestable'} y ${por}: una obra no garantiza la seguridad. Se reubican los hogares en riesgo crítico y el resto de la zona se protege con obras.`,
    }
  }
  if (tipo === 'inundacion' && A >= 0.85 && informal >= 0.5) {
    return {
      medida: 'reubicar',
      razon: `Viviendas informales (${pct(informal)}) en la orilla del arroyo o del río: se reubican los hogares en riesgo crítico y el resto de la zona se protege con obras.`,
    }
  }
  if (A >= 0.55) {
    const t = tipo as Exclude<Amenaza, 'ninguna'>
    const quien =
      pesoFisica * Vf >= (1 - pesoFisica) * Vs
        ? 'viviendas frágiles (material precario, pocos pisos)'
        : 'hogares muy vulnerables (pobreza, niños y adultos mayores)'
    return {
      medida: 'mitigar',
      razon:
        t === 'inundacion' && canalizado >= 0.5
          ? `Amenaza ${palabraAmenaza(A)} de ${de} y ${quien}. El arroyo ya está canalizado (zonificación del Distrito): toca mantener y limpiar el canal, destapar sumideros y elevar viviendas.`
          : `Amenaza ${palabraAmenaza(A)} de ${de} y ${quien}. La obra ataca la causa: ${ACCION_MITIGAR[t]}.`,
    }
  }
  if (Vs >= Vf || Vs >= 0.45) {
    return {
      medida: 'comunicar',
      razon:
        `Amenaza media de ${de} y hogares vulnerables. Una obra no se justifica; sí alerta temprana, simulacros y un plan comunitario.` +
        (tipo !== 'inundacion'
          ? ''
          : sinCanalizar >= 0.25
            ? ' Parte del arroyo sigue sin canalizar (zonificación del Distrito): esa es la obra pendiente.'
            : canalizado >= 0.5
              ? ' El arroyo ya está canalizado (zonificación del Distrito): el peligro que queda es el agua que corre por las calles.'
              : ''),
    }
  }
  return {
    medida: 'vigilar',
    razon: `Amenaza media de ${de} y viviendas y hogares poco vulnerables: seguimiento y revisión en la próxima temporada.`,
  }
}
