// Iconos propios (sin librerías): trazos SVG en una grilla de 24×24.
// La misma definición se pinta en la leyenda (SVG en línea) y en el mapa (imagen de MapLibre),
// así la leyenda y el mapa nunca se contradicen.
import type { Map as MLMap } from 'maplibre-gl'
import { MEDIDA_COLOR, type Amenaza, type Medida } from '../data/schema'
import type { TipoReporte } from '../data/reportes'

/** Cada glifo: trazos (stroke) y, opcional, rellenos. */
interface Glifo {
  trazos: string[]
  rellenos?: string[]
}

export const GLIFOS = {
  // Amenazas
  inundacion: { trazos: ['M12 3.2C9 7.2 6.4 10.2 6.4 13.8a5.6 5.6 0 0 0 11.2 0C17.6 10.2 15 7.2 12 3.2Z', 'M9.4 14.6a2.7 2.7 0 0 0 2.4 2.3'] },
  deslizamiento: { trazos: ['M3 20.5V8.5l18 12Z'], rellenos: ['M15.2 9.6a1.9 1.9 0 1 1-.01 0Z', 'M19.4 13.2a1.5 1.5 0 1 1-.01 0Z', 'M17.6 5.4a1.2 1.2 0 1 1-.01 0Z'] },
  incendio: { trazos: ['M12 3c1 3.8 5.3 6 5.3 11a5.3 5.3 0 0 1-10.6 0c0-2.6 1.3-4.1 2.6-5.2.1 2 1 3.2 2.5 3.7-.5-3.6-.7-6.6.2-9.5Z'] },
  ninguna: { trazos: ['M6 12h12'] },
  // Medidas
  reubicar: { trazos: ['M2.8 11.6 8.6 6.8l5.8 4.8', 'M4.6 10.2V18h8V10.2', 'M15.6 14.6h6', 'M19 11.8l2.8 2.8-2.8 2.8'] },
  mitigar: { trazos: ['M12 3.2 19 6v5.6c0 4.4-2.9 7.8-7 9.3-4.1-1.5-7-4.9-7-9.3V6Z', 'M8.9 12.1l2.2 2.2 4.1-4.3'] },
  comunicar: { trazos: ['M4 9.8v4.4h3.2L14 18V6L7.2 9.8Z', 'M17.2 9.4a3.8 3.8 0 0 1 0 5.2', 'M19.6 7.2a7 7 0 0 1 0 9.6'] },
  vigilar: { trazos: ['M2.6 12C5 7.6 8.3 5.6 12 5.6s7 2 9.4 6.4c-2.4 4.4-5.7 6.4-9.4 6.4S5 16.4 2.6 12Z'], rellenos: ['M12 8.9a3.1 3.1 0 1 1-.01 0Z'] },
  // Reportes ciudadanos
  arroyo: { trazos: ['M3 8.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0', 'M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0', 'M3 17.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0'] },
  agua: { trazos: ['M4.5 11 12 4.8l7.5 6.2', 'M6.6 9.4V14', 'M17.4 9.4V14', 'M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0'] },
  grieta: { trazos: ['M4 4h16v16H4Z', 'M12.6 4 10 9.4l3.6 3.2-2.8 7.4'] },
  humo: { trazos: ['M7.2 18.4a4 4 0 0 1 .3-8 5.2 5.2 0 0 1 9.9 1.2 3.4 3.4 0 0 1-.4 6.8Z', 'M9 6.2c.8-1 .8-2 0-3', 'M13 6.2c.8-1 .8-2 0-3'] },
  vivienda: { trazos: ['M3 11.2 12 4l9 7.2', 'M5.2 9.6V20h13.6V9.6', 'M12.4 10.6 10.8 14l2.6 2-1.6 4'] },
  // Interfaz
  alerta: { trazos: ['M12 3.6 21.4 20H2.6Z', 'M12 9.6v4.6', 'M12 17.1v.2'] },
  campana: { trazos: ['M6 16.4V11a6 6 0 0 1 12 0v5.4l1.6 1.8H4.4Z', 'M10 21h4'] },
  pin: { trazos: ['M12 21c-4-4.6-6.5-8-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 13 16 16.4 12 21Z'], rellenos: ['M12 7.6a2.3 2.3 0 1 1-.01 0Z'] },
  check: { trazos: ['M5 12.5l4.4 4.4L19 7.4'] },
  luna: { trazos: ['M20 14.6A8 8 0 1 1 9.4 4a6.4 6.4 0 0 0 10.6 10.6Z'] },
  sol: { trazos: ['M12 8.2a3.8 3.8 0 1 1-.01 0Z', 'M12 2.6v1.8', 'M12 19.6v1.8', 'M2.6 12h1.8', 'M19.6 12h1.8', 'M5.4 5.4l1.3 1.3', 'M17.3 17.3l1.3 1.3', 'M5.4 18.6l1.3-1.3', 'M17.3 6.7l1.3-1.3'] },
  edificios: { trazos: ['M3 21h18', 'M5 21V10l5-3v14', 'M10 21V4l9 4v13', 'M13 10h3', 'M13 14h3', 'M13 18h3'] },
} satisfies Record<string, Glifo>

export type NombreGlifo = keyof typeof GLIFOS

export const GLIFO_REPORTE: Record<TipoReporte, NombreGlifo> = {
  arroyo: 'arroyo',
  inundacion: 'agua',
  grieta: 'grieta',
  deslizamiento: 'deslizamiento',
  humo: 'humo',
  vivienda: 'vivienda',
}

export const COLOR_AMENAZA: Record<Amenaza, string> = {
  inundacion: '#38bdf8',
  deslizamiento: '#d6a46b',
  incendio: '#fb7185',
  ninguna: '#94a3b8',
}
export const COLOR_REPORTE = '#a78bfa'
export const NAVY = '#08121f'

/** Icono en línea para la interfaz (hereda el color del texto). */
export function Icono({ n, size = 16, color = 'currentColor', grosor = 2, className }: { n: NombreGlifo; size?: number; color?: string; grosor?: number; className?: string }) {
  const g: Glifo = GLIFOS[n]
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {g.trazos.map((d, i) => (
        <path key={i} d={d} />
      ))}
      {g.rellenos?.map((d, i) => (
        <path key={`r${i}`} d={d} fill={color} stroke="none" />
      ))}
    </svg>
  )
}

/** Disco de color con el glifo blanco (igual que los marcadores del mapa). */
export function Insignia({ n, fondo, size = 20 }: { n: NombreGlifo; fondo: string; size?: number }) {
  return (
    <span className="insignia" style={{ width: size, height: size, background: fondo }}>
      <Icono n={n} size={Math.round(size * 0.66)} color="#fff" grosor={2.4} />
    </span>
  )
}

// ——— Imágenes para MapLibre ———

const PR = 2 // densidad: nítido en proyector y pantallas retina

function lienzo(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w * PR
  c.height = h * PR
  const ctx = c.getContext('2d')!
  ctx.scale(PR, PR)
  return { c, ctx }
}

function pintarGlifo(ctx: CanvasRenderingContext2D, n: NombreGlifo, x: number, y: number, tam: number, color: string, grosor = 2.2) {
  const g: Glifo = GLIFOS[n]
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(tam / 24, tam / 24)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = grosor
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  g.trazos.forEach((d) => ctx.stroke(new Path2D(d)))
  g.rellenos?.forEach((d) => ctx.fill(new Path2D(d)))
  ctx.restore()
}

function disco(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fondo: string, borde = NAVY, anchoBorde = 2) {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = fondo
  ctx.fill()
  ctx.lineWidth = anchoBorde
  ctx.strokeStyle = borde
  ctx.stroke()
}

function agregar(map: MLMap, id: string, c: HTMLCanvasElement) {
  if (map.hasImage(id)) map.removeImage(id)
  const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
  map.addImage(id, data, { pixelRatio: PR })
}

/**
 * Registra todas las imágenes del mapa (síncrono, antes de crear las capas de símbolos):
 * - zona-<medida>-<amenaza>: disco del color de la medida con su glifo y una mini-insignia de la amenaza.
 * - rep-<tipo>: pin violeta de reporte ciudadano.
 * - alerta-roja / alerta-naranja: triángulo de alerta temprana.
 * - glifo-<amenaza>: glifo blanco suelto para las manzanas a zoom cercano.
 */
export function registrarIconos(map: MLMap) {
  const medidas = Object.keys(MEDIDA_COLOR) as Medida[]
  const amenazas: Amenaza[] = ['inundacion', 'deslizamiento', 'incendio', 'ninguna']
  for (const m of medidas) {
    for (const a of amenazas) {
      const W = 40
      const { c, ctx } = lienzo(W, W)
      ctx.shadowColor = 'rgba(0,0,0,0.55)'
      ctx.shadowBlur = 5
      disco(ctx, 17, 17, 13, MEDIDA_COLOR[m], '#ffffff', 2)
      ctx.shadowBlur = 0
      pintarGlifo(ctx, m, 7.5, 7.5, 19, '#ffffff', 2.4)
      if (a !== 'ninguna') {
        disco(ctx, 30, 30, 8.2, NAVY, COLOR_AMENAZA[a], 1.6)
        pintarGlifo(ctx, a, 24.5, 24.5, 11, COLOR_AMENAZA[a], 2.6)
      }
      agregar(map, `zona-${m}-${a}`, c)
    }
  }
  for (const [tipo, g] of Object.entries(GLIFO_REPORTE)) {
    const { c, ctx } = lienzo(30, 38)
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 4
    ctx.fillStyle = COLOR_REPORTE
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    const p = new Path2D('M15 36C9 29 3 23.5 3 15a12 12 0 0 1 24 0c0 8.5-6 14-12 21Z')
    ctx.fill(p)
    ctx.shadowBlur = 0
    ctx.stroke(p)
    pintarGlifo(ctx, g, 7.5, 7.5, 15, '#ffffff', 2.4)
    agregar(map, `rep-${tipo}`, c)
  }
  for (const [nivel, color] of [
    ['roja', '#ef4444'],
    ['naranja', '#fb923c'],
  ] as const) {
    const { c, ctx } = lienzo(28, 26)
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = 4
    const t = new Path2D('M14 2.5 26 23.5H2Z')
    ctx.fillStyle = color
    ctx.lineJoin = 'round'
    ctx.fill(t)
    ctx.shadowBlur = 0
    ctx.lineWidth = 1.8
    ctx.strokeStyle = '#ffffff'
    ctx.stroke(t)
    ctx.strokeStyle = NAVY
    ctx.lineWidth = 2.6
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(14, 10)
    ctx.lineTo(14, 16)
    ctx.moveTo(14, 19.6)
    ctx.lineTo(14, 19.8)
    ctx.stroke()
    agregar(map, `alerta-${nivel}`, c)
  }
  for (const a of amenazas) {
    const { c, ctx } = lienzo(16, 16)
    pintarGlifo(ctx, a, 1, 1, 14, '#ffffff', 2.6)
    agregar(map, `glifo-${a}`, c)
  }
}
