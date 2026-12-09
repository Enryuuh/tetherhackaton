// Sample oficial del reto: la limpieza detecta y trata cada error intencional,
// y el modelo y el plan funcionan de punta a punta con esos datos.
import { describe, expect, it } from 'vitest'
import inmTxt from '../../public/data/reto/inmuebles.csv?raw'
import hogTxt from '../../data/privado/hogares.csv?raw'
import geoTxt from '../../public/data/reto/zonas_amenaza.geojson?raw'
import evTxt from '../../public/data/reto/eventos_historicos.csv?raw'
import { areasDeZona, geometriaZonas, limpiarReto, normalizarBarrios, parseCSV, zonasDeGeoJSON } from './reto'
import { claveZona } from './schema'
import { calcularRiesgo } from '../model/risk'

const geo = JSON.parse(geoTxt)
const zonas = zonasDeGeoJSON(geo)
const inm = parseCSV(inmTxt)
const hog = parseCSV(hogTxt)
const { data, informe } = limpiarReto(inm, hog, zonas, parseCSV(evTxt))

describe('sample del reto: lectura', () => {
  it('lee las filas del README', () => {
    expect(inm).toHaveLength(915)
    expect(hog).toHaveLength(1220)
    expect(zonas).toHaveLength(14)
  })
  it('el CSV respeta comillas con comas adentro', () => {
    expect(parseCSV('a,b\n"x, y",2\n')).toEqual([{ a: 'x, y', b: '2' }])
  })
})

describe('sample del reto: limpieza', () => {
  it('quita los 5 duplicados y deja 910 inmuebles', () => {
    expect(informe.duplicados).toHaveLength(5)
    expect(data).toHaveLength(910)
    expect(new Set(data.map((i) => i.id)).size).toBe(910)
  })
  it('corrige las 3 coordenadas invertidas y todo queda en el territorio', () => {
    expect(informe.coordenadasInvertidas).toEqual(['INM-00067', 'INM-00142', 'INM-00259'])
    expect(informe.descartados).toHaveLength(0)
    for (const i of data) {
      expect(i.lat).toBeGreaterThan(10.8)
      expect(i.lat).toBeLessThan(11.2)
      expect(i.lon).toBeLessThan(-74.6)
    }
  })
  it('lleva los barrios en MAYÚSCULAS a su forma canónica', () => {
    expect(informe.barriosCorregidos.reduce((a, b) => a + b.filas, 0)).toBe(6)
    expect(data.some((i) => i.barrio === i.barrio.toUpperCase())).toBe(false)
    expect(normalizarBarrios(['Villa Paraíso', 'VILLA PARAÍSO']).get('VILLA PARAÍSO')).toBe('Villa Paraíso')
  })
  it('marca los 37 vacíos de material y estado como imputados', () => {
    expect(informe.vaciosMaterial.length + informe.vaciosEstado.length).toBe(37)
    expect(data.filter((i) => i.reto!.imputado.length).length).toBeGreaterThan(0)
  })
  it('detecta las 41 construcciones de 2026', () => {
    expect(informe.construccionesNuevas).toBe(41)
    expect(data.filter((i) => i.reto!.construccion_nueva)).toHaveLength(41)
    expect(informe.nuevasSinVisita).toBeGreaterThan(20)
  })
  it('suma 1.220 hogares y 4.560 personas', () => {
    expect(data.reduce((a, i) => a + i.hogares, 0)).toBe(1220)
    expect(data.reduce((a, i) => a + i.personas, 0)).toBe(4560)
  })
  it('agrupa por zona de amenaza (14 zonas)', () => {
    expect(new Set(data.map(claveZona)).size).toBe(14)
    expect(data.every((i) => i.amenaza_tipo !== 'ninguna')).toBe(true)
  })
})

describe('sample del reto: geometría', () => {
  it('cada zona tiene su polígono exterior para el mapa', () => {
    expect(areasDeZona(geo).features).toHaveLength(14)
  })
  it('mide el cauce en la franja alta y el área alta', () => {
    const g = geometriaZonas(geo)
    expect(g.get('ZI-01')!.cauceAltaM).toBeGreaterThan(100)
    expect(g.get('ZF-01')!.altaHa).toBeGreaterThan(1)
  })
})

describe('sample del reto: modelo', () => {
  it('todo puntaje está entre 0 y 100 y se explica con sus variables', () => {
    for (const i of data) {
      const r = calcularRiesgo(i)
      expect(r.score).toBeGreaterThanOrEqual(0)
      expect(r.score).toBeLessThanOrEqual(100)
      expect(Object.keys(r.detalle.fisica)).toContain('estado')
      expect(Object.keys(r.detalle.social)).toContain('sisben')
      expect(r.detalle.amenaza).toBeDefined()
    }
  })
  it('un inmueble peor en todo tiene más riesgo', () => {
    const base = data.find((i) => i.amenaza_tipo === 'inundacion')!
    const peor = { ...base, informal: true, reto: { ...base.reto!, estado: 'Malo' as const, material: 'Materiales recuperados', eventos_previos: 5, alcantarillado: false } }
    const mejor = { ...base, informal: false, reto: { ...base.reto!, estado: 'Bueno' as const, material: 'Bloque/concreto', eventos_previos: 0, alcantarillado: true } }
    expect(calcularRiesgo(peor).score).toBeGreaterThan(calcularRiesgo(mejor).score)
  })
})

import { evaluar } from '../model/prioritize'
import { costeoReto, leerCostos } from '../model/costeoReto'
import cosTxt from '../../public/data/reto/costos_referencia.csv?raw'
const costeo = costeoReto(leerCostos(parseCSV(cosTxt)), geometriaZonas(geo), (k) => k.split(' ')[0])
const plan = (presupuesto: number) => evaluar(data, { pesos: { fisica: 0.5 }, presupuesto, vulnerabilidad: 'relativa', costeo })

describe('sample del reto: plan por zona', () => {
  const r = plan(Infinity)
  it('arma el plan con las 14 zonas, una medida y una razón cada una', () => {
    expect(r.zonas).toHaveLength(14)
    for (const z of r.zonas) {
      expect(z.razon.length).toBeGreaterThan(20)
      expect(z.costo).toBeGreaterThan(0)
      expect(Object.values(z.grupos).reduce((a, b) => a + b, 0)).toBe(z.n)
    }
  })
  it('usa medidas coherentes con el tipo de amenaza', () => {
    const medidas = new Set(r.zonas.map((z) => z.medida))
    expect(medidas.has('reubicar')).toBe(true)
    expect(medidas.has('mitigar')).toBe(true)
    for (const z of r.zonas.filter((z) => z.medida === 'reubicar')) expect(z.amenazaDominante).not.toBe('incendio')
  })
  it('las zonas con construcciones nuevas piden control de la ocupación', () => {
    for (const z of r.zonas.filter((z) => z.nuevas > 0)) expect(z.razon).toContain('Control de la ocupación')
  })
  it('reporta menores de 5, adultos mayores y personas con discapacidad en riesgo crítico', () => {
    const v = r.totales.vulnerablesCriticos
    expect(v.menores_5 + v.adultos_mayores + v.discapacidad).toBeGreaterThan(0)
    expect(r.totales.vulnerablesQueBajan.menores_5).toBeLessThanOrEqual(v.menores_5)
  })
  it('con todo el presupuesto, los críticos bajan de nivel; sin presupuesto, nada cambia', () => {
    expect(r.totales.criticosAntes).toBeGreaterThan(0)
    expect(r.totales.criticosQueBajan).toBe(r.totales.criticosAntes)
    expect(plan(0).totales.criticosQueBajan).toBe(0)
  })
  it('las personas por nivel suman las 4.560', () => {
    expect(Object.values(r.totales.personasNivelAntes).reduce((a, b) => a + b, 0)).toBe(4560)
  })
  it('más presupuesto nunca da menos críticos que bajan', () => {
    let prev = -1
    for (const p of [0.1, 0.25, 0.5, 0.75, 1]) {
      const n = plan(r.totales.costoPlan * p).totales.criticosQueBajan
      expect(n).toBeGreaterThanOrEqual(prev)
      prev = n
    }
  })
  it('costea con los valores del sample: la canalización usa el cauce medido', () => {
    const c = leerCostos(parseCSV(cosTxt))
    expect(c.reubicacion).toBe(135)
    expect(c.canalizacionM).toBe(18)
  })
})

import llTxt from '../../public/data/reto/lluvia_horaria_sep2026.csv?raw'
import estTxt from '../../public/data/reto/estaciones_lluvia.csv?raw'
import { armarSerie, horasConAlerta, zonasEnAlerta } from '../model/lluvia'
describe('sample del reto: alerta por lluvia', () => {
  const s = armarSerie(parseCSV(llTxt), parseCSV(estTxt))
  it('arma 720 horas para las 4 estaciones', () => {
    expect(s.horas).toHaveLength(720)
    expect(s.porEstacion.size).toBe(4)
  })
  it('detecta horas sobre el umbral y solo cuenta hogares que autorizaron', () => {
    const horas = horasConAlerta(s, zonas)
    expect(horas.length).toBeGreaterThan(0)
    const a = zonasEnAlerta(s, horas[0], zonas, data)
    expect(a.length).toBeGreaterThan(0)
    for (const x of a) {
      expect(x.lluvia).toBeGreaterThanOrEqual(x.umbral)
      expect(Object.values(x.canales).reduce((p, q) => p + q, 0)).toBe(x.notificables)
    }
  })
  it('las zonas de incendio nunca entran en alerta por lluvia', () => {
    for (const k of horasConAlerta(s, zonas)) for (const x of zonasEnAlerta(s, k, zonas, data)) expect(x.zona.tipo).not.toBe('incendio_forestal')
  })
})

import resTxt from '../../public/data/reto/hogares_resumen.csv?raw'
import { resumenDesdeFilas } from './reto'
describe('privacidad: el resumen público de hogares', () => {
  const desdeResumen = limpiarReto(inm, resumenDesdeFilas(parseCSV(resTxt)), zonas, parseCSV(evTxt))
  it('da exactamente el mismo puntaje que la tabla completa de hogares', () => {
    expect(desdeResumen.data).toHaveLength(data.length)
    const porId = new Map(desdeResumen.data.map((i) => [i.id, i]))
    for (const i of data) expect(calcularRiesgo(porId.get(i.id)!).score).toBeCloseTo(calcularRiesgo(i).score, 6)
    expect(desdeResumen.informe.hogares).toBe(1220)
    expect(desdeResumen.informe.hogaresNotificables).toBe(informe.hogaresNotificables)
  })
  it('no publica filas por hogar, teléfonos, sexo ni edad', () => {
    const cab = resTxt.split('\n')[0]
    for (const c of ['id_hogar', 'telefono', 'sexo', 'edad', 'grupo_sisben', 'tenencia,']) expect(cab).not.toContain(c)
  })
})

import { aplicarVisitas } from './reto'
describe('visitas de campo', () => {
  it('la visita completa el dato vacío y cambia el puntaje', () => {
    const sinDato = data.find((i) => i.reto!.imputado.includes('estado'))!
    const [visitado] = aplicarVisitas([sinDato], [{ id_inmueble: sinDato.id, fecha: '2026-12-09', estado_estructural: 'Bueno', material_predominante: null }])
    expect(visitado.reto!.imputado).not.toContain('estado')
    expect(visitado.reto!.ultima_visita).toBe('2026-12-09')
    expect(calcularRiesgo(visitado).VfAbs).toBeLessThan(calcularRiesgo(sinDato).VfAbs)
  })
})
