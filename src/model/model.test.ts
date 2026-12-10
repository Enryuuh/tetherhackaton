import { describe, expect, it } from 'vitest'
import type { Inmueble } from '../data/schema'
import { calcularRiesgo, nivelDe, normalizadorRelativo } from './risk'
import { aplicarMedida, COSTO_UNITARIO, decidirMedida } from './measures'
import { evaluar, soloMonitoreo } from './prioritize'
import { calcularAlertas, nivelAlerta } from './alertas'
import { financiar, MEZCLA } from './financiamiento'
import { desdeCSV, desdeGeoJSON, normalizarAmenaza, normalizarNivel } from '../data/adapter'
import { derivar, escenarioEn, indiceDeFecha, MULT_MAX, MULT_MIN, percentil } from './clima'
import { ordenarColaCampo, recomendarAgendamiento, simularComunicacion } from './agendamiento'
import { fechaHumana, interpretarMensajeFamilia, mensajeInicialBot, responderBotConQvac, respuestaFamiliaNo, respuestaFamiliaSi } from './chatCampo'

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
  it('más presupuesto nunca baja menos críticos (monotonía)', () => {
    const mix: Inmueble[] = [
      ...data,
      ...Array.from({ length: 6 }, (_, k) => ({ ...base, id: `d${k}`, barrio: 'Pequeña', amenaza_tipo: 'incendio' as const, amenaza_nivel: 0.9 })),
    ]
    let prev = -1
    for (let p = 0; p <= 5000; p += 50) {
      const b = evaluar(mix, { pesos: { fisica: 0.5 }, presupuesto: p }).totales.criticosQueBajan
      expect(b).toBeGreaterThanOrEqual(prev)
      prev = b
    }
  })
  it('se respeta el orden: una zona solo entra si entraron todas las anteriores', () => {
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: 1000 })
    const conMedida = r.zonas.filter((z) => z.medida !== 'vigilar')
    const k = conMedida.findIndex((z) => !z.enPlan)
    if (k >= 0) expect(conMedida.slice(k).every((z) => !z.enPlan)).toBe(true)
  })
  it('la zona con más personas en riesgo va primero', () => {
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: Infinity })
    expect(r.zonas[0].barrio).toBe('Ladera')
    expect(r.zonas.at(-1)!.barrio).toBe('Seguro')
  })
})

describe('calibración con datos agregados', () => {
  const ciudad: Inmueble[] = Array.from({ length: 40 }, (_, k) => ({
    ...base,
    id: `m${k}`,
    barrio: `B${k % 4}`,
    amenaza_tipo: k % 5 === 0 ? ('ninguna' as const) : ('inundacion' as const),
    amenaza_nivel: 0.9,
    informal: false,
    material: 0.3 + (k % 10) * 0.02,
    ipm: 0.2 + (k % 7) * 0.03,
    hogares: 1 + (k % 3) * 20,
  }))
  it('la vulnerabilidad relativa es un percentil en [0,1] y conserva el orden', () => {
    const norm = normalizadorRelativo(ciudad)
    const v = ciudad.map((i) => calcularRiesgo(i, { fisica: 0.5 }, undefined, norm))
    for (const r of v) {
      expect(r.Vf).toBeGreaterThanOrEqual(0)
      expect(r.Vf).toBeLessThanOrEqual(1)
    }
    const abs = ciudad.map((i) => calcularRiesgo(i, { fisica: 0.5 }))
    const iMax = abs.reduce((m, r, k) => (r.Vf > abs[m].Vf ? k : m), 0)
    const iMin = abs.reduce((m, r, k) => (r.Vf < abs[m].Vf ? k : m), 0)
    expect(v[iMax].Vf).toBeGreaterThan(v[iMin].Vf)
  })
  it('la relativa usa más rango que la absoluta con datos comprimidos', () => {
    const rango = (xs: number[]) => Math.max(...xs) - Math.min(...xs)
    const abs = ciudad.map((i) => calcularRiesgo(i, { fisica: 0.5 }).score)
    const rel = ciudad.map((i) => calcularRiesgo(i, { fisica: 0.5 }, undefined, normalizadorRelativo(ciudad)).score)
    expect(rango(rel)).toBeGreaterThan(rango(abs))
  })
  it('el costo de la zona se calcula por hogar', () => {
    const z = [{ ...base, id: 'h1', barrio: 'Z', amenaza_tipo: 'inundacion' as const, amenaza_nivel: 0.7, informal: false, hogares: 30 }]
    const r = evaluar(z, { pesos: { fisica: 0.5 }, presupuesto: Infinity })
    const medida = r.inmuebles[0].medida
    expect(r.zonas[0].costo).toBeCloseTo(COSTO_UNITARIO[medida] * 30)
  })
  it('un crítico en zona de vigilar o comunicar recibe mitigación puntual', () => {
    const r = evaluar(ciudad, { pesos: { fisica: 0.5 }, presupuesto: Infinity, vulnerabilidad: 'relativa' })
    for (const e of r.inmuebles) {
      const z = r.zonas.find((x) => x.barrio === e.inmueble.barrio)!
      if (e.riesgo.nivel === 'critico' && (z.medida === 'vigilar' || z.medida === 'comunicar')) expect(e.medida).toBe('mitigar')
    }
  })
  it('totales de personas: las que bajan no superan a las críticas', () => {
    const r = evaluar(ciudad, { pesos: { fisica: 0.5 }, presupuesto: Infinity, vulnerabilidad: 'relativa' })
    expect(r.totales.personasQueBajan).toBeLessThanOrEqual(r.totales.personasCriticasAntes)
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

describe('clima (NASA POWER)', () => {
  const dias = 120
  const fechas = Array.from({ length: dias }, (_, k) => {
    const d = new Date(Date.UTC(2024, 0, 1) + k * 86400000)
    return d.toISOString().slice(0, 10).replace(/-/g, '')
  })
  // 60 días secos y calientes, luego 60 días lluviosos
  const serie = {
    fuente: 'test',
    descargado: '2026-12-07',
    fechas,
    lluvia: fechas.map((_, k) => (k < 60 ? 0 : 25)),
    tmax: fechas.map((_, k) => (k < 60 ? 35 : 29)),
    hr: fechas.map((_, k) => (k < 60 ? 60 : 90)),
    viento: fechas.map(() => 3),
  }
  const d = derivar(serie)

  it('percentil con empates usa rango medio', () => {
    expect(percentil([0, 0, 0, 0], 0)).toBe(0.5)
    expect(percentil([1, 2, 3, 4], 5)).toBe(1)
    expect(percentil([1, 2, 3, 4], 0)).toBe(0)
  })
  it('acumulados y racha seca', () => {
    expect(d.lluvia3[70]).toBe(75)
    expect(d.lluvia30[100]).toBe(750)
    expect(d.diasSecos[59]).toBe(60)
    expect(d.diasSecos[61]).toBe(0)
  })
  it('lluvia sube inundación/deslizamiento; sequía sube incendio', () => {
    const seco = escenarioEn(d, 55)
    const lluvioso = escenarioEn(d, 110)
    expect(lluvioso.mult.inundacion).toBeGreaterThan(seco.mult.inundacion)
    expect(lluvioso.mult.deslizamiento).toBeGreaterThan(seco.mult.deslizamiento)
    expect(seco.mult.incendio).toBeGreaterThan(lluvioso.mult.incendio)
  })
  it('multiplicadores en [MULT_MIN, MULT_MAX]', () => {
    for (let i = 0; i < dias; i++) {
      for (const v of Object.values(escenarioEn(d, i).mult)) {
        expect(v).toBeGreaterThanOrEqual(MULT_MIN)
        expect(v).toBeLessThanOrEqual(MULT_MAX)
      }
    }
  })
  it('busca la fecha más cercana anterior', () => {
    expect(indiceDeFecha(d, '20231201')).toBe(0)
    expect(indiceDeFecha(d, '20240105')).toBe(4)
    expect(indiceDeFecha(d, '20991231')).toBe(dias - 1)
  })
  it('la amenaza ajustada nunca pasa de 1 y sin clima no cambia', () => {
    const r1 = calcularRiesgo(base)
    const r2 = calcularRiesgo(base, { fisica: 0.5 }, { deslizamiento: 1.4 })
    expect(r2.A).toBeLessThanOrEqual(1)
    expect(r2.score).toBeGreaterThanOrEqual(r1.score)
    expect(calcularRiesgo(base, { fisica: 0.5 }, {}).score).toBe(r1.score)
  })
  it('clima lluvioso aumenta los críticos en ladera', () => {
    const data: Inmueble[] = Array.from({ length: 10 }, (_, k) => ({ ...base, id: `l${k}`, amenaza_nivel: 0.7 }))
    const seco = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: 0, clima: { deslizamiento: 0.7 } })
    const lluvia = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: 0, clima: { deslizamiento: 1.4 } })
    expect(lluvia.totales.criticosAntes).toBeGreaterThan(seco.totales.criticosAntes)
  })
})

describe('adapter (más casos)', () => {
  it('columnas faltantes toman valores por defecto', () => {
    const [i] = desdeCSV('lat,lon\n10.9,-74.8')
    expect(i.amenaza_tipo).toBe('ninguna')
    expect(i.hogares).toBe(1)
    expect(i.estrato).toBe(2)
    expect(i.barrio).toBe('Sin barrio')
  })
  it('descarta filas sin coordenadas', () => {
    expect(desdeCSV('lat,lon,barrio\n,,X\n10.9,-74.8,Y').map((i) => i.barrio)).toEqual(['Y'])
  })
  it('GeoJSON con polígonos usa el centroide', () => {
    const fc = {
      type: 'FeatureCollection' as const,
      features: [{ geometry: { type: 'Polygon', coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2]]] }, properties: { barrio: 'P' } }],
    }
    const [i] = desdeGeoJSON(fc)
    expect(i.lon).toBe(1)
    expect(i.lat).toBe(1)
  })
})

describe('alertas tempranas', () => {
  const data: Inmueble[] = [
    ...Array.from({ length: 5 }, (_, k) => ({ ...base, id: `l${k}`, barrio: 'Ladera' })),
    ...Array.from({ length: 5 }, (_, k) => ({ ...base, id: `i${k}`, barrio: 'Arroyo', amenaza_tipo: 'inundacion' as const, amenaza_nivel: 0.9 })),
    { ...base, id: 'b1', barrio: 'Baja', amenaza_tipo: 'inundacion' as const, amenaza_nivel: 0.1, material: 0.1, informal: false, ipm: 0.1 },
  ]
  it('umbrales de nivel de alerta', () => {
    expect(nivelAlerta(1)).toBeNull()
    expect(nivelAlerta(1.2)).toBe('naranja')
    expect(nivelAlerta(1.35)).toBe('roja')
  })
  it('sin escenario climático no hay alertas', () => {
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: 0 })
    expect(calcularAlertas(r, undefined)).toEqual([])
  })
  it('solo alerta la amenaza por encima de lo normal y solo barrios en alto o crítico', () => {
    const mult = { inundacion: 1.35, deslizamiento: 1, incendio: 0.8 }
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: 0, clima: mult })
    const a = calcularAlertas(r, mult)
    expect(a).toHaveLength(1)
    expect(a[0].amenaza).toBe('inundacion')
    expect(a[0].nivel).toBe('roja')
    expect(a[0].barrios.map((b) => b.barrio)).toEqual(['Arroyo'])
    expect(a[0].personas).toBe(5 * base.personas)
    expect(a[0].mensaje).toContain('Arroyo')
  })
})

describe('financiamiento mixto', () => {
  const data: Inmueble[] = [
    ...Array.from({ length: 6 }, (_, k) => ({ ...base, id: `l${k}`, barrio: 'Ladera' })),
    ...Array.from({ length: 6 }, (_, k) => ({ ...base, id: `i${k}`, barrio: 'Arroyo', amenaza_tipo: 'inundacion' as const, amenaza_nivel: 0.7, informal: false })),
  ]
  it('la mezcla de cada medida suma 100%', () => {
    for (const fuentes of Object.values(MEZCLA)) expect(fuentes.reduce((a, f) => a + f.pct, 0)).toBeCloseTo(1)
  })
  it('lo financiado cuadra con el costo del plan', () => {
    const r = evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: Infinity })
    const f = financiar(r)
    expect(f.total).toBeCloseTo(r.totales.costoPlan)
    expect(Object.values(f.porTipo).reduce((a, b) => a + b, 0)).toBeCloseTo(f.total)
  })
  it('presupuesto 0 => nada que financiar', () => {
    const f = financiar(evaluar(data, { pesos: { fisica: 0.5 }, presupuesto: 0 }))
    expect(f.total).toBe(0)
  })
})

describe('soloMonitoreo', () => {
  it('vigilar sin críticos puntuales no cuesta; con puntuales o con otra medida sí', () => {
    expect(soloMonitoreo({ medida: 'vigilar', puntuales: 0 })).toBe(true)
    expect(soloMonitoreo({ medida: 'vigilar', puntuales: 2 })).toBe(false)
    expect(soloMonitoreo({ medida: 'comunicar', puntuales: 0 })).toBe(false)
  })
})

describe('decidirMedida con arroyo canalizado', () => {
  const base = { amenazaDominante: 'inundacion' as const, A: 0.7, Vf: 0.6, Vs: 0.4, informal: 0.1, fraccionCritica: 0.1, pesoFisica: 0.5 }
  it('si el arroyo ya está canalizado, mitigar habla de mantenimiento del canal', () => {
    const d = decidirMedida({ ...base, canalizado: 0.8 })
    expect(d.medida).toBe('mitigar')
    expect(d.razon).toContain('ya está canalizado')
    expect(d.razon).not.toContain('canalización')
  })
  it('en comunicar, dice si el arroyo sigue sin canalizar o ya lo está', () => {
    const c = { ...base, A: 0.45, Vf: 0.3, Vs: 0.6 }
    expect(decidirMedida(c).medida).toBe('comunicar')
    expect(decidirMedida({ ...c, sinCanalizar: 0.4 }).razon).toContain('sin canalizar')
    expect(decidirMedida({ ...c, canalizado: 0.7 }).razon).toContain('ya está canalizado')
    expect(decidirMedida(c).razon).not.toContain('canaliza')
  })
  it('sin dato o sin canalizar, propone canalización', () => {
    expect(decidirMedida(base).razon).toContain('canalización')
    expect(decidirMedida({ ...base, canalizado: 0.2 }).razon).toContain('canalización')
  })
})

describe('localidad de la zona', () => {
  it('es la localidad donde vive la mayoría de la gente, no la del primer inmueble', () => {
    const datos: Inmueble[] = [
      { ...base, id: 'a', barrio: 'Limítrofe', localidad: 'Riomar', personas: 10 },
      { ...base, id: 'b', barrio: 'Limítrofe', localidad: 'Metropolitana', personas: 200 },
      { ...base, id: 'c', barrio: 'Limítrofe', localidad: 'Metropolitana', personas: 50 },
    ]
    const r = evaluar(datos, { pesos: { fisica: 0.5 }, presupuesto: 0 })
    expect(r.zonas[0].localidad).toBe('Metropolitana')
  })
})

describe('mensaje de alerta', () => {
  it('dice el total de barrios cuando no caben todos y separa las ideas por línea', () => {
    const datos: Inmueble[] = Array.from({ length: 8 }, (_, i) => ({ ...base, id: `m${i}`, barrio: `B${i}`, amenaza_tipo: 'inundacion' as const, amenaza_nivel: 0.95 }))
    const r = evaluar(datos, { pesos: { fisica: 0.5 }, presupuesto: 0 })
    const [a] = calcularAlertas(r, { inundacion: 1.4, deslizamiento: 1, incendio: 1 }, 'Clima del 30 abr 2026', 6)
    expect(a.mensaje.split('\n')[0]).toBe('ALERTA ROJA POR INUNDACIÓN · Clima del 30 abr 2026')
    expect(a.mensaje).toContain('y 2 más (8 en total)')
    expect(a.mensaje.trim().endsWith('Emergencias: línea 123.')).toBe(true)
  })
})

describe('agente de agendamiento de citas', () => {
  const retoBase = {
    id_zona: 'ZD-01',
    nombre_zona: 'Alto Bonito',
    nivel_amenaza: 'alta' as const,
    fuente_amenaza: 'Ladera',
    distancia_cauce_m: null,
    distancia_vegetacion_m: null,
    pendiente_pct: 36,
    material: 'Madera',
    estado: 'Malo' as const,
    alcantarillado: false,
    muro: false,
    eventos_previos: 2,
    fecha_ultimo_evento: '2025-10-12',
    anio_construccion: 2018,
    ultima_visita: null,
    uso: 'Residencial',
    menores_5: 1,
    adultos_mayores: 2,
    discapacidad: 0,
    sisben: 1,
    hogares_sisben_a: 2,
    tenencia_insegura: 1,
    hogares_notificables: 2,
    canales: { WhatsApp: 0, Llamada: 1, SMS: 0, 'Visita presencial': 1 },
    eventos_zona: 10,
    imputado: [] as string[],
    construccion_nueva: false,
  }

  it('respeta Ley 1581: sin autorización de notificaciones solo recomienda visita presencial', () => {
    const inm: Inmueble = { ...base, id: 'INM-1', estrato: 3, reto: { ...retoBase, hogares_notificables: 0, canales: {} } }
    const [ev] = evaluar([inm], { pesos: { fisica: 0.5 }, presupuesto: 0 }).inmuebles
    const rec = recomendarAgendamiento(ev)
    expect(rec.autorizadoDigital).toBe(false)
    expect(rec.canalOptimo).toBe('Visita presencial')
    expect(rec.canalRespaldo).toBeNull()
    expect(rec.puntajes.filter((p) => p.canal !== 'Visita presencial').every((p) => !p.permitido && p.puntaje === 0)).toBe(true)
  })

  it('en estrato 1 + SISBÉN A + riesgo crítico + adultos mayores prioriza visita presencial con urgencia inmediata', () => {
    const inm: Inmueble = { ...base, id: 'INM-2', estrato: 1, reto: retoBase }
    const [ev] = evaluar([inm], { pesos: { fisica: 0.5 }, presupuesto: 0 }).inmuebles
    const rec = recomendarAgendamiento(ev)
    expect(rec.urgencia).toBe('inmediata')
    expect(rec.plazoDias).toBe(2)
    expect(rec.canalOptimo).toBe('Visita presencial')
    expect(rec.franjaSugerida).toBe('manana')
    expect(rec.guion).toContain('INM-2')
  })

  it('en estrato 3 + SISBÉN C-D + riesgo moderado con autorización recomienda WhatsApp', () => {
    const inm: Inmueble = {
      ...base,
      id: 'INM-3',
      estrato: 3,
      informal: false,
      amenaza_nivel: 0.4,
      reto: {
        ...retoBase,
        nivel_amenaza: 'baja',
        pendiente_pct: 10,
        material: 'Bloque/concreto',
        estado: 'Bueno',
        muro: true,
        eventos_previos: 0,
        ultima_visita: '2026-06-01',
        adultos_mayores: 0,
        discapacidad: 0,
        sisben: 0.2,
        hogares_sisben_a: 0,
        hogares_notificables: 1,
        canales: { WhatsApp: 1 },
      },
    }
    const [ev] = evaluar([inm], { pesos: { fisica: 0.5 }, presupuesto: 0 }).inmuebles
    const rec = recomendarAgendamiento(ev)
    expect(rec.canalOptimo).toBe('WhatsApp')
    expect(rec.urgencia).toBe('programada')
    expect(rec.franjaSugerida).toBe('tarde')
  })

  it('ordena la cola de campo según vulnerabilidad social, física o construcciones nuevas sin visita', () => {
    const a: Inmueble = { ...base, id: 'A', material: 0.9, informal: true, ipm: 0.1, dependientes: 0.1, estrato: 4 }
    const b: Inmueble = { ...base, id: 'B', material: 0.1, informal: false, ipm: 0.95, dependientes: 0.8, estrato: 1 }
    const evs = evaluar([a, b], { pesos: { fisica: 0.5 }, presupuesto: 0 }).inmuebles
    expect(ordenarColaCampo(evs, 'vuln_social')[0].inmueble.id).toBe('B')
    expect(ordenarColaCampo(evs, 'vuln_fisica')[0].inmueble.id).toBe('A')
  })

  it('simula el envío de mensaje por celular y escala al canal de respaldo si no contesta', () => {
    const wa = simularComunicacion({
      id_inmueble: 'INM-00010',
      barrio: 'La Esperanza',
      canal: 'WhatsApp',
      evento: 'agendada',
      fecha: '2026-12-11',
      franja: 'manana',
      telefono: '300***9182',
    })
    expect(wa.destino).toBe('300***9182')
    expect(wa.estadoEntrega).toContain('WhatsApp')
    expect(wa.mensaje).toContain('2026-12-11')

    const sinResp = simularComunicacion({
      id_inmueble: 'INM-00010',
      barrio: 'La Esperanza',
      canal: 'WhatsApp',
      evento: 'no_contactado',
      fecha: '2026-12-11',
      franja: 'manana',
      canalRespaldo: 'Llamada',
    })
    expect(sinResp.siguienteAccion).toContain('Llamada')
  })

  it('chatCampo: fechas humanas, variaciones naturales, intención libre y respaldo sin QVAC', async () => {
    expect(fechaHumana('2026-12-11')).toBe('viernes 11 de dic')
    const citaBase = {
      id: 1,
      id_inmueble: 'INM-00045',
      fecha: '2026-12-11',
      franja: 'manana' as const,
      canal: 'WhatsApp' as const,
      urgencia: 'inmediata' as const,
      motivo: 'Riesgo crítico',
      notas: '',
      estado: 'agendada' as const,
    }
    const saludo = mensajeInicialBot(citaBase, 'Villa del Sol', '+57 315***8421', '2024-06-19')
    expect(saludo).toContain('viernes 11 de dic')
    expect(saludo).toContain('seguimiento')
    expect(respuestaFamiliaSi(citaBase)).not.toContain('2026-12-11')
    expect(respuestaFamiliaNo(citaBase)).not.toContain('2026-12-11')

    expect(interpretarMensajeFamilia('Sí claro, aquí los espero!', 'manana').intencion).toBe('confirmar')
    expect(interpretarMensajeFamilia('Uy no puedo en la mañana, mejor en la tarde', 'manana')).toEqual({
      intencion: 'reagendar',
      franjaPreferida: 'tarde',
    })

    const resp = await responderBotConQvac({
      iaLista: false,
      contexto: 'prueba',
      mensajeFamilia: 'sí',
      respaldo: 'Respaldo natural',
    })
    expect(resp).toBe('Respaldo natural')
  })
})
