import { describe, expect, it } from 'vitest'
import type { Inmueble } from '../data/schema'
import { calcularRiesgo, nivelDe } from './risk'
import { aplicarMedida, decidirMedida } from './measures'
import { evaluar } from './prioritize'
import { desdeCSV, normalizarAmenaza, normalizarNivel } from '../data/adapter'

const base: Inmueble = {
  id: 'x',
  lon: -74.8,
  lat: 10.95,
  barrio: 'B',
  localidad: 'L',
  amenaza_tipo: 'deslizamiento',
  amenaza_nivel: 0.95,
  material: 0.9,
  pisos: 1,
  informal: true,
  estrato: 1,
  hogares: 2,
  personas: 9,
  ipm: 0.8,
  dependientes: 0.5,
}

describe('riesgo', () => {
  it('umbrales de nivel', () => {
    expect(nivelDe(0)).toBe('bajo')
    expect(nivelDe(25)).toBe('medio')
    expect(nivelDe(50)).toBe('alto')
    expect(nivelDe(75)).toBe('critico')
    expect(nivelDe(100)).toBe('critico')
  })
  it('sin amenaza => riesgo 0', () => {
    expect(calcularRiesgo({ ...base, amenaza_tipo: 'ninguna' }).score).toBe(0)
  })
  it('caso extremo es crítico y está en [0,100]', () => {
    const r = calcularRiesgo(base)
    expect(r.score).toBeGreaterThanOrEqual(75)
    expect(r.score).toBeLessThanOrEqual(100)
  })
  it('estrato alto y material sólido baja el riesgo', () => {
    const r = calcularRiesgo({ ...base, material: 0.1, informal: false, estrato: 6, ipm: 0.05, pisos: 3 })
    expect(r.score).toBeLessThan(calcularRiesgo(base).score)
  })
})

describe('medidas', () => {
  it('reubicar en ladera muy alta con informalidad', () => {
    const d = decidirMedida({ amenazaDominante: 'deslizamiento', A: 0.85, Vf: 0.7, Vs: 0.6, informal: 0.5, fraccionCritica: 0.4, pesoFisica: 0.5 })
    expect(d.medida).toBe('reubicar')
  })
  it('mitigar con amenaza alta', () => {
    expect(decidirMedida({ amenazaDominante: 'inundacion', A: 0.7, Vf: 0.6, Vs: 0.4, informal: 0.1, fraccionCritica: 0.1, pesoFisica: 0.5 }).medida).toBe('mitigar')
  })
  it('comunicar con amenaza media y Vs alta', () => {
    expect(decidirMedida({ amenazaDominante: 'inundacion', A: 0.4, Vf: 0.3, Vs: 0.6, informal: 0, fraccionCritica: 0, pesoFisica: 0.5 }).medida).toBe('comunicar')
  })
  it('vigilar con amenaza baja', () => {
    expect(decidirMedida({ amenazaDominante: 'incendio', A: 0.2, Vf: 0.9, Vs: 0.9, informal: 1, fraccionCritica: 0, pesoFisica: 0.5 }).medida).toBe('vigilar')
  })
  it('las medidas nunca suben factores', () => {
    const f = { A: 0.8, Vf: 0.7, Vs: 0.6 }
    for (const m of ['reubicar', 'mitigar', 'comunicar', 'vigilar'] as const) {
      const g = aplicarMedida(f, m, 'inundacion')
      expect(g.A).toBeLessThanOrEqual(f.A)
      expect(g.Vf).toBeLessThanOrEqual(f.Vf)
      expect(g.Vs).toBeLessThanOrEqual(f.Vs)
    }
  })
})

describe('plan', () => {
  const data: Inmueble[] = [
    ...Array.from({ length: 10 }, (_, k) => ({ ...base, id: `a${k}`, barrio: 'Ladera' })),
    ...Array.from({ length: 10 }, (_, k) => ({ ...base, id: `b${k}`, barrio: 'Arroyo', amenaza_tipo: 'inundacion' as const, amenaza_nivel: 0.7, informal: false })),
    ...Array.from({ length: 5 }, (_, k) => ({ ...base, id: `c${k}`, barrio: 'Seguro', amenaza_tipo: 'ninguna' as const })),
  ]
  it('los conteos cuadran antes y después', () => {
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: Infinity })
    const suma = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
    expect(suma(r.totales.nivelesAntes)).toBe(data.length)
    expect(suma(r.totales.nivelesDespues)).toBe(data.length)
    expect(r.totales.criticosDespues).toBe(r.totales.criticosAntes - r.totales.criticosQueBajan)
  })
  it('el plan completo baja críticos y nunca sube riesgo', () => {
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: Infinity })
    expect(r.totales.criticosQueBajan).toBeGreaterThan(0)
    for (const e of r.inmuebles) expect(e.scoreDespues).toBeLessThanOrEqual(e.riesgo.score + 1e-9)
  })
  it('presupuesto 0 => nada cambia', () => {
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: 0 })
    expect(r.totales.criticosQueBajan).toBe(0)
    expect(r.totales.costoPlan).toBe(0)
  })
  it('la zona con más personas en riesgo va primero', () => {
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: Infinity })
    expect(r.zonas[0].barrio).toBe('Ladera')
    expect(r.zonas.at(-1)!.barrio).toBe('Seguro')
  })
})

describe('adapter', () => {
  it('normaliza etiquetas', () => {
    expect(normalizarAmenaza('Remoción en masa')).toBe('deslizamiento')
    expect(normalizarAmenaza('Inundación por arroyo')).toBe('inundacion')
    expect(normalizarNivel('Alta')).toBe(0.8)
    expect(normalizarNivel(80)).toBe(0.8)
  })
  it('lee CSV con columnas distintas', () => {
    const csv = 'OBJECTID;LATITUD;LONGITUD;NOMBRE_BARRIO;AMENAZA;NIVEL_AMENAZA;ESTRATO\n7;10,95;-74,8;Rebolo;Inundación;Alta;1'
    const [i] = desdeCSV(csv)
    expect(i.id).toBe('7')
    expect(i.barrio).toBe('Rebolo')
    expect(i.amenaza_tipo).toBe('inundacion')
    expect(i.amenaza_nivel).toBe(0.8)
    expect(i.lat).toBeCloseTo(10.95)
  })
})
