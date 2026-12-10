import { describe, expect, it } from 'vitest'
import serie from '../../public/data/clima/barranquilla.json'
import { derivar, type SerieClima } from './clima'
import { añoActual, indicadoresAnuales, proyeccionDe, proyectarAño, theilSen } from './proyeccion'

describe('Theil–Sen y Mann–Kendall', () => {
  const xs = Array.from({ length: 20 }, (_, k) => 2001 + k)

  it('recupera la pendiente de una recta aunque haya años extremos', () => {
    const ys = xs.map((x) => 100 + 3 * (x - 2001))
    ys[9] = 900 // un año de La Niña no mueve la pendiente
    const t = theilSen(xs, ys)
    expect(t.pendiente).toBeCloseTo(3, 5)
    expect(t.significativa).toBe(true)
    expect(t.pendienteMin).toBeLessThanOrEqual(3)
    expect(t.pendienteMax).toBeGreaterThanOrEqual(3)
  })

  it('una serie sin tendencia no es significativa', () => {
    const ys = xs.map((_, k) => (k % 2 ? 10 : 12))
    const t = theilSen(xs, ys)
    expect(t.significativa).toBe(false)
    expect(Math.abs(t.pendiente)).toBeLessThan(0.2)
  })
})

describe('Proyección con NASA POWER Barranquilla', () => {
  const d = derivar(serie as SerieClima)
  const p = proyeccionDe(d)

  it('usa solo años completos (2001–2025)', () => {
    const años = indicadoresAnuales(d).map((a) => a.año)
    expect(años[0]).toBe(2001)
    expect(años.at(-1)).toBe(2025)
    expect(años).toHaveLength(25)
    expect(añoActual(p)).toBe(2025)
  })

  it('el último año completo queda en ×1 (la proyección mide el cambio desde hoy)', () => {
    const hoy = proyectarAño(p, añoActual(p))
    for (const k of ['inundacion', 'deslizamiento', 'incendio'] as const) expect(hoy.mult[k]).toBeCloseTo(1, 6)
  })

  it('los multiplicadores proyectados quedan en el rango del modelo y el intervalo contiene el valor central', () => {
    for (const año of [2030, 2040, 2050]) {
      const a = proyectarAño(p, año)
      for (const k of ['inundacion', 'deslizamiento', 'incendio'] as const) {
        expect(a.mult[k]).toBeGreaterThanOrEqual(0.6)
        expect(a.mult[k]).toBeLessThanOrEqual(1.4)
        expect(a.multMin[k]).toBeLessThanOrEqual(a.mult[k] + 1e-9)
        expect(a.multMax[k]).toBeGreaterThanOrEqual(a.mult[k] - 1e-9)
      }
      expect(a.valores.lluviaAnual.min).toBeLessThanOrEqual(a.valores.lluviaAnual.valor)
    }
  })
})
