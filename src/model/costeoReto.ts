import type { Amenaza, Inmueble, Medida } from '../data/schema'
import type { Costeo } from './prioritize'
import type { Fila, GeometriaZona } from '../data/reto'

/**
 * Costeo del plan con los costos de referencia FICTICIOS del sample (costos_referencia.csv).
 * Unidades en millones de COP. Supuestos del equipo (explícitos, se muestran en la app):
 * - Reubicar: una vivienda VIP/VIS por hogar.
 * - Mitigar (obra de zona):
 *   · inundación: canalizar el cauce en la franja de amenaza alta (metros medidos en el GeoJSON);
 *   · deslizamiento: 12 m de muro + 12 m de drenaje por inmueble intervenido (frente típico de un lote);
 *   · incendio: franja cortafuego en las hectáreas de amenaza alta.
 * - Mitigar (por inmueble): mejoramiento estructural si el estado es malo o sin dato, más una visita técnica.
 * - Comunicar: alerta temprana y simulacro por hogar (supuesto del equipo, el sample no lo costea).
 * - Vigilar: una visita técnica a cada construcción nueva sin visita (control de la ocupación).
 */
export interface CostosReto {
  reubicacion: number
  mejoramiento: number
  muroM: number
  drenajeM: number
  canalizacionM: number
  limpiezaCauceM: number
  cortafuegoHa: number
  visita: number
}

export const FRENTE_LOTE_M = 12
export const COMUNICAR_POR_HOGAR = 0.15

const buscar = (filas: Fila[], patron: RegExp, def: number) => {
  const f = filas.find((x) => patron.test(x.intervencion))
  const n = f ? parseFloat(f.costo_referencia_cop) : NaN
  return Number.isFinite(n) ? n / 1e6 : def
}

export function leerCostos(filas: Fila[]): CostosReto {
  return {
    reubicacion: buscar(filas, /reubicaci/i, 135),
    mejoramiento: buscar(filas, /mejoramiento/i, 28),
    muroM: buscar(filas, /muro/i, 3.2),
    drenajeM: buscar(filas, /drenaje/i, 0.65),
    canalizacionM: buscar(filas, /canalizaci/i, 18),
    limpiezaCauceM: buscar(filas, /limpieza y mantenimiento/i, 0.12),
    cortafuegoHa: buscar(filas, /cortafuego/i, 4.5),
    visita: buscar(filas, /visita/i, 0.35),
  }
}

export function costeoReto(c: CostosReto, geometria: Map<string, GeometriaZona>, idZona: (clave: string) => string): Costeo {
  return {
    inmueble: (i: Inmueble, medida: Medida) => {
      const r = i.reto
      switch (medida) {
        case 'reubicar':
          return c.reubicacion * Math.max(1, i.hogares)
        case 'mitigar': {
          const mejora = !r || r.estado === 'Malo' || r.estado === null ? c.mejoramiento : 0
          const ladera = i.amenaza_tipo === 'deslizamiento' ? FRENTE_LOTE_M * (c.muroM + c.drenajeM) : 0
          return mejora + ladera + c.visita
        }
        case 'comunicar':
          return COMUNICAR_POR_HOGAR * Math.max(1, i.hogares)
        case 'vigilar':
          return r?.construccion_nueva && !r.ultima_visita ? c.visita : 0
      }
    },
    zona: (clave: string, _medida: Medida, tipo: Amenaza) => {
      const g = geometria.get(idZona(clave))
      if (!g) return 0
      if (tipo === 'inundacion') return g.cauceAltaM * c.canalizacionM
      if (tipo === 'incendio') return g.altaHa * c.cortafuegoHa
      return 0
    },
  }
}
