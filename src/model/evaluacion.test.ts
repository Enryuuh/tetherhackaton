// Evaluación del modelo de riesgo con el sample oficial: fija los hallazgos de docs/evaluacion-modelo.md
import { describe, expect, it } from 'vitest'
import inmTxt from '../../public/data/reto/inmuebles.csv?raw'
import resTxt from '../../public/data/reto/hogares_resumen.csv?raw'
import geoTxt from '../../public/data/reto/zonas_amenaza.geojson?raw'
import evTxt from '../../public/data/reto/eventos_historicos.csv?raw'
import { limpiarReto, parseCSV, resumenDesdeFilas, zonasDeGeoJSON } from '../data/reto'
import { evaluar } from './prioritize'
import { calcularRiesgo, normalizadorRelativo, PESOS_DEFAULT } from './risk'
import { kendall, monteCarlo, ordenZonas, puntajes, sensibilidadSinDato, spearman, variablesDe } from './evaluacion'

const geo = JSON.parse(geoTxt)
const { data } = limpiarReto(parseCSV(inmTxt), resumenDesdeFilas(parseCSV(resTxt)), zonasDeGeoJSON(geo), parseCSV(evTxt))
const r = evaluar(data, { pesos: PESOS_DEFAULT, presupuesto: Infinity, vulnerabilidad: 'relativa' })
const ex = r.inmuebles.filter((e) => e.inmueble.amenaza_tipo !== 'ninguna')
const vars = ex.map((e) => variablesDe(e.inmueble, e.riesgo.A))
const base = puntajes(vars)

describe('Evaluación del modelo: consistencia y explicabilidad', () => {
  it('cada puntaje se reconstruye exactamente desde sus variables y pesos publicados', () => {
    for (let k = 0; k < ex.length; k++) expect(base[k]).toBeCloseTo(ex[k].riesgo.score, 9)
  })

  it('el orden de zonas se reproduce con la regla documentada Σ(puntaje/100 × personas)', () => {
    expect(ordenZonas(vars, base)).toEqual(r.zonas.map((z) => z.barrio))
  })

  it('sin amenaza alta no hay críticos: la vulnerabilidad sola no hace crítico un inmueble', () => {
    const noAlta = ex.filter((e) => e.inmueble.reto!.nivel_amenaza !== 'alta')
    expect(Math.max(...noAlta.map((e) => e.riesgo.score))).toBeLessThan(75)
  })

  it('con la misma amenaza alta, la vulnerabilidad separa casos: el puntaje va de casi 0 a más de 90', () => {
    const alta = ex.filter((e) => e.inmueble.reto!.nivel_amenaza === 'alta').map((e) => e.riesgo.score)
    expect(Math.max(...alta) - Math.min(...alta)).toBeGreaterThan(80)
  })

  it('monotonía: empeorar el material o el estado de una vivienda nunca baja su puntaje', () => {
    const norm = normalizadorRelativo(data)
    let revisados = 0
    for (const e of ex.slice(0, 200)) {
      const i = e.inmueble
      if (!i.reto) continue
      const peor = { ...i, reto: { ...i.reto, material: 'Materiales recuperados', estado: 'Malo' as const } }
      expect(calcularRiesgo(peor, PESOS_DEFAULT, undefined, norm).score).toBeGreaterThanOrEqual(calcularRiesgo(i, PESOS_DEFAULT, undefined, norm).score - 1e-9)
      revisados++
    }
    expect(revisados).toBeGreaterThan(100)
  })
})

describe('Evaluación del modelo: sensibilidad a los pesos', () => {
  it('con el peso físico entre 0,4 y 0,6 el ranking de inmuebles casi no cambia (Spearman ≥ 0,98)', () => {
    for (const w of [0.4, 0.6]) expect(spearman(base, puntajes(vars, { w }))).toBeGreaterThanOrEqual(0.98)
  })

  it('el orden de zonas es estable entre 0,3 y 0,7 (Kendall ≥ 0,9)', () => {
    const oz = ordenZonas(vars, base)
    for (const w of [0.3, 0.7]) expect(kendall(oz, ordenZonas(vars, puntajes(vars, { w })))).toBeGreaterThanOrEqual(0.9)
  })

  it('Monte Carlo: con cada peso interno ±30 % y w entre 0,35 y 0,65, las 3 primeras zonas no cambian', () => {
    const mc = monteCarlo(vars, 300, 0.3)
    expect(mc.primeraEstable).toBeGreaterThanOrEqual(0.95)
    for (const v of Object.values(mc.top3Estable)) expect(v).toBeGreaterThanOrEqual(0.95)
    expect(mc.spearmanP5).toBeGreaterThan(0.95)
  })

  it('el valor asignado a material o estado vacío casi no cambia el número de críticos (43–45)', () => {
    const s = sensibilidadSinDato(r.inmuebles)
    for (const x of s) {
      expect(x.criticos).toBeGreaterThanOrEqual(43)
      expect(x.criticos).toBeLessThanOrEqual(45)
    }
  })
})
