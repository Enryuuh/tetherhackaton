// Contrato de datos: lo que generan los scripts (public/data) debe encajar con el
// esquema, el adapter, el modelo y el mapa, sin caer en valores por defecto.
import { describe, expect, it } from 'vitest'
import realTxt from '../../public/data/real/inmuebles.geojson?raw'
import barriosTxt from '../../public/data/real/barrios.geojson?raw'
import seedTxt from '../../public/data/seed/inmuebles.geojson?raw'
import climaTxt from '../../public/data/clima/barranquilla.json?raw'
import inundTxt from '../../public/data/real/inundacion_pot.geojson?raw'
import arroyosTxt from '../../public/data/real/arroyos_estado.geojson?raw'
import { desdeGeoJSON } from './adapter'
import { AMENAZAS } from './schema'
import { evaluar } from '../model/prioritize'
import { fuenteLegible, VARIABLES_FUENTE } from './fuentes'

type Props = Record<string, unknown>
type FC = { type: string; features: { geometry: { type: string; coordinates: number[] }; properties: Props }[] }

const real = JSON.parse(realTxt) as FC
const barrios = JSON.parse(barriosTxt) as FC
const seed = JSON.parse(seedTxt) as FC

const CAMPOS = ['id', 'barrio', 'localidad', 'amenaza_tipo', 'amenaza_nivel', 'material', 'pisos', 'informal',
  'estrato', 'hogares', 'personas', 'ipm', 'dependientes'] as const
const LOCALIDADES = new Set(['Suroccidente', 'Suroriente', 'Metropolitana', 'Riomar', 'Norte - Centro Histórico'])
const TIPOS = new Set<string>([...AMENAZAS, 'ninguna'])

function revisarEsquema(fc: FC, nombre: string) {
  describe(`${nombre}: esquema`, () => {
    it('es una colección de puntos con datos', () => {
      expect(fc.type).toBe('FeatureCollection')
      expect(fc.features.length).toBeGreaterThan(100)
      for (const f of fc.features) expect(f.geometry.type).toBe('Point')
    })

    it('tiene exactamente los campos del esquema (más fuente_*)', () => {
      for (const f of fc.features) {
        const claves = Object.keys(f.properties)
        for (const c of CAMPOS) expect(claves, `${f.properties.id} sin ${c}`).toContain(c)
        const extra = claves.filter((k) => !(CAMPOS as readonly string[]).includes(k))
        expect(extra.every((k) => k.startsWith('fuente_') || k === 'arroyo' || k === 'riesgo_pot'), `extra: ${extra}`).toBe(true)
      }
    })

    it('tipos y rangos válidos', () => {
      for (const { properties: p } of fc.features) {
        expect(TIPOS.has(String(p.amenaza_tipo)), String(p.amenaza_tipo)).toBe(true)
        for (const k of ['amenaza_nivel', 'material', 'ipm', 'dependientes']) {
          const v = p[k] as number
          expect(typeof v).toBe('number')
          expect(v >= 0 && v <= 1, `${p.id} ${k}=${v}`).toBe(true)
        }
        expect(typeof p.informal).toBe('boolean')
        for (const k of ['pisos', 'estrato', 'hogares', 'personas']) expect(Number.isInteger(p[k]), `${p.id} ${k}`).toBe(true)
        expect(p.estrato as number).toBeGreaterThanOrEqual(1)
        expect(p.estrato as number).toBeLessThanOrEqual(6)
        expect(p.pisos as number).toBeGreaterThanOrEqual(1)
        expect(p.hogares as number).toBeGreaterThanOrEqual(1)
        expect(p.personas as number).toBeGreaterThanOrEqual(1)
        if (p.amenaza_tipo === 'ninguna') expect(p.amenaza_nivel).toBe(0)
      }
    })

    it('ids únicos y coordenadas dentro de Barranquilla', () => {
      const ids = fc.features.map((f) => f.properties.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const f of fc.features) {
        const [lon, lat] = f.geometry.coordinates
        expect(lon > -75.0 && lon < -74.7 && lat > 10.85 && lat < 11.12, `${f.properties.id} ${lon},${lat}`).toBe(true)
      }
    })

    it('el adapter lo lee tal cual, sin usar valores por defecto', () => {
      const leidos = desdeGeoJSON(fc as never)
      expect(leidos.length).toBe(fc.features.length)
      leidos.forEach((i, k) => {
        const p = fc.features[k].properties
        for (const c of CAMPOS) expect(i[c], `${p.id} ${c}`).toEqual(p[c])
      })
    })

    it('la localidad es una de las cinco del Distrito', () => {
      for (const { properties: p } of fc.features) expect(LOCALIDADES.has(String(p.localidad)), String(p.localidad)).toBe(true)
    })

    it('el modelo produce puntajes finitos para todo el dataset', () => {
      const r = evaluar(desdeGeoJSON(fc as never), { pesos: { fisica: 0.5 }, presupuesto: Infinity, vulnerabilidad: 'relativa' })
      expect(r.inmuebles.length).toBe(fc.features.length)
      for (const e of r.inmuebles) {
        expect(Number.isFinite(e.riesgo.score)).toBe(true)
        expect(e.riesgo.score).toBeGreaterThanOrEqual(0)
        expect(e.riesgo.score).toBeLessThanOrEqual(100)
        expect(e.scoreDespues).toBeLessThanOrEqual(e.riesgo.score + 1e-9)
      }
    })
  })
}

revisarEsquema(real, 'datos reales')
revisarEsquema(seed, 'semilla')

describe('datos reales: unidad, peso y barrios', () => {
  it('cada feature es una manzana DANE (id MZ- + 22 dígitos)', () => {
    for (const { properties: p } of real.features) expect(String(p.id)).toMatch(/^MZ-\d{22}$/)
  })

  it('pesa menos de 15 MB', () => {
    expect(new TextEncoder().encode(realTxt).length).toBeLessThan(15e6)
  })

  it('cada barrio de las manzanas tiene polígono en barrios.geojson (el mapa une por nombre exacto)', () => {
    const poligonos = new Set(barrios.features.map((f) => String(f.properties.barrio)))
    const sinPoligono = [...new Set(real.features.map((f) => String(f.properties.barrio)))].filter((b) => !poligonos.has(b))
    expect(sinPoligono).toEqual([])
  })

  it('barrios.geojson trae barrio y localidad válidos, sin nombres repetidos', () => {
    const nombres = barrios.features.map((f) => String(f.properties.barrio))
    expect(new Set(nombres).size).toBe(nombres.length)
    for (const { properties: p } of barrios.features) {
      expect(String(p.barrio).trim()).not.toBe('')
      expect(LOCALIDADES.has(String(p.localidad)), String(p.localidad)).toBe(true)
    }
  })
})

describe('fidelidad geográfica de las amenazas', () => {
  const tipoPorBarrio = (b: string) => real.features.filter((f) => String(f.properties.barrio).toUpperCase() === b).map((f) => f.properties.amenaza_tipo)

  it('los barrios planos de la ribera no salen con deslizamiento (la licuefacción no es ladera)', () => {
    for (const b of ['LA LUZ', 'REBOLO', 'LA CHINITA', 'LAS FLORES', 'PRIMERO DE MAYO', 'BARLOVENTO']) expect(tipoPorBarrio(b), b).not.toContain('deslizamiento')
  })

  it('la ladera suroccidental sí tiene deslizamiento', () => {
    for (const b of ['EL BOSQUE', 'NUEVA COLOMBIA', 'CARLOS MEISEL']) expect(tipoPorBarrio(b), b).toContain('deslizamiento')
  })
})

describe('trazabilidad', () => {
  it('el adapter conserva las fuentes de cada manzana', () => {
    const leidos = desdeGeoJSON(real as never)
    for (const i of leidos) {
      expect(i.fuentes, i.id).toBeDefined()
      for (const [k] of VARIABLES_FUENTE) expect(i.fuentes?.[k], `${i.id} fuente_${k}`).toBeTruthy()
    }
  })

  it('cada código de fuente tiene texto legible (no se muestra el código crudo)', () => {
    const codigos = new Set(real.features.flatMap((f) => Object.entries(f.properties).filter(([k]) => k.startsWith('fuente_')).map(([, v]) => String(v))))
    for (const c of codigos) expect(fuenteLegible(c).texto, c).not.toBe(c)
  })
})

describe('clima NASA POWER', () => {
  it('cada serie tiene un valor por fecha', () => {
    const c = JSON.parse(climaTxt) as Record<string, unknown>
    const fechas = c.fechas as string[]
    expect(fechas.length).toBeGreaterThan(365 * 20)
    for (const k of ['lluvia', 'tmax', 'hr', 'viento']) {
      const serie = c[k] as unknown[] | undefined
      if (serie) expect(serie.length, k).toBe(fechas.length)
    }
  })
})

describe('inundacion_pot.geojson (capa oficial U-11 del mapa)', () => {
  const fc = JSON.parse(inundTxt) as { features: { properties: Record<string, string>; geometry: { type: string } }[] }
  it('trae polígonos con nivel válido, profundidad y fuente, y pesa poco', () => {
    expect(fc.features.length).toBeGreaterThan(1000)
    for (const f of fc.features) {
      expect(['Polygon', 'MultiPolygon']).toContain(f.geometry.type)
      expect(['alto', 'medio', 'bajo']).toContain(f.properties.nivel)
      expect(f.properties.profundidad).toBeTruthy()
      expect(f.properties.fuente).toBe('POT-U11-miciudad')
    }
    expect(inundTxt.length).toBeLessThan(2e6)
  })
})

describe('arroyos_estado.geojson (influencia de arroyos del Distrito)', () => {
  it('trae las zonas canalizada y no canalizada con su fuente', () => {
    const fc = JSON.parse(arroyosTxt) as { features: { properties: Record<string, string> }[] }
    const estados = fc.features.map((f) => f.properties.estado).sort()
    expect(estados).toEqual(['canalizado', 'no canalizado'])
    for (const f of fc.features) expect(f.properties.fuente).toBe('Distrito-influencia-arroyos')
    expect(arroyosTxt.length).toBeLessThan(2e6)
  })
})

describe('invariantes del plan con los datos reales', () => {
  const data = desdeGeoJSON(real as never)
  const base = { pesos: { fisica: 0.5 }, vulnerabilidad: 'relativa' as const }
  const total = evaluar(data, { ...base, presupuesto: Infinity }).zonas.reduce((a, z) => a + z.costo, 0)
  const planes = [0, 0.1, 0.25, 0.5, 0.75, 1].map((p) => evaluar(data, { ...base, presupuesto: total * p + (p === 1 ? 1 : 0) }))

  it('presupuesto 0: nada cambia', () => {
    const t = planes[0].totales
    expect(t.criticosDespues).toBe(t.criticosAntes)
    expect(t.personasRiesgoDespues).toBeCloseTo(t.personasRiesgoAntes, 6)
    expect(planes[0].zonas.filter((z) => z.enPlan && z.costo > 0)).toHaveLength(0)
  })

  it('más presupuesto nunca da menos críticos que bajan ni más personas en riesgo', () => {
    for (let i = 1; i < planes.length; i++) {
      expect(planes[i].totales.criticosDespues).toBeLessThanOrEqual(planes[i - 1].totales.criticosDespues)
      expect(planes[i].totales.personasRiesgoDespues).toBeLessThanOrEqual(planes[i - 1].totales.personasRiesgoDespues + 1e-6)
    }
  })

  it('el riesgo de ninguna manzana sube y los conteos por nivel cuadran', () => {
    for (const r of planes) {
      for (const e of r.inmuebles) expect(e.scoreDespues).toBeLessThanOrEqual(e.riesgo.score + 1e-9)
      const suma = (x: Record<string, number>) => Object.values(x).reduce((a, b) => a + b, 0)
      expect(suma(r.totales.nivelesAntes)).toBe(r.inmuebles.length)
      expect(suma(r.totales.nivelesDespues)).toBe(r.inmuebles.length)
    }
  })

  it('el costo del plan nunca supera el presupuesto', () => {
    planes.forEach((r, i) => {
      expect(r.totales.costoPlan).toBeLessThanOrEqual(total * [0, 0.1, 0.25, 0.5, 0.75, 1][i] + 1 + 1e-6)
    })
  })
})

describe('barrio asignado por cercanía (trazabilidad por zona)', () => {
  it('la suma por zona cuadra con las manzanas marcadas como «-cercano» en el GeoJSON', () => {
    const r = evaluar(desdeGeoJSON(real as never), { pesos: { fisica: 0.5 }, presupuesto: Infinity, vulnerabilidad: 'relativa' })
    const marcadas = real.features.filter((f) => /-cercano$|^OSM-place-nodo$/.test(String(f.properties.fuente_barrio))).length
    expect(r.zonas.reduce((a, z) => a + z.fueraDeBarrio, 0)).toBe(marcadas)
  })
})

describe('coherencia de los datos reales', () => {
  it('cada manzana tiene al menos una persona por hogar y no más de 8', () => {
    for (const f of real.features) {
      const p = f.properties as { id: string; personas: number; hogares: number }
      expect(p.personas, p.id).toBeGreaterThanOrEqual(p.hogares)
      expect(p.personas / p.hogares, p.id).toBeLessThanOrEqual(8)
    }
  })

  it('los totales por barrio de barrios.geojson cuadran con las manzanas', () => {
    const suma = new Map<string, { n: number; p: number }>()
    for (const f of real.features) {
      const b = String(f.properties.barrio)
      const s = suma.get(b) ?? { n: 0, p: 0 }
      suma.set(b, { n: s.n + 1, p: s.p + Number(f.properties.personas) })
    }
    for (const f of barrios.features) {
      const s = suma.get(String(f.properties.barrio)) ?? { n: 0, p: 0 }
      expect(Number(f.properties.manzanas), String(f.properties.barrio)).toBe(s.n)
      expect(Number(f.properties.personas), String(f.properties.barrio)).toBe(s.p)
    }
  })

  it('la población total es la que cita el README (1.114.754 personas en 7.812 manzanas)', () => {
    expect(real.features).toHaveLength(7812)
    expect(real.features.reduce((a, f) => a + Number(f.properties.personas), 0)).toBe(1114754)
  })
})
