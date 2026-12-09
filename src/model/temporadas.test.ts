import { describe, expect, it } from 'vitest'
import inmTxt from '../../public/data/reto/inmuebles.csv?raw'
import resTxt from '../../public/data/reto/hogares_resumen.csv?raw'
import geoTxt from '../../public/data/reto/zonas_amenaza.geojson?raw'
import evTxt from '../../public/data/reto/eventos_historicos.csv?raw'
import { limpiarReto, parseCSV, resumenDesdeFilas, zonasDeGeoJSON } from '../data/reto'
import { evaluar } from './prioritize'
import { PESOS_DEFAULT } from './risk'
import { alertasTemporada, nivelAlerta, temporadaDe } from './temporadas'

const { data } = limpiarReto(parseCSV(inmTxt), resumenDesdeFilas(parseCSV(resTxt)), zonasDeGeoJSON(JSON.parse(geoTxt)), parseCSV(evTxt))
const r = evaluar(data, { pesos: PESOS_DEFAULT, presupuesto: Infinity, vulnerabilidad: 'relativa' })

describe('Alertas por temporada', () => {
  it('temporadas de Barranquilla: diciembre seca, octubre segunda de lluvias', () => {
    expect(temporadaDe(12).id).toBe('seca')
    expect(temporadaDe(10).id).toBe('lluvias2')
    expect(temporadaDe(5).id).toBe('lluvias1')
  })

  it('en temporada seca solo se avisa a zonas de incendio; en octubre a inundación y deslizamiento', () => {
    const dic = alertasTemporada(r.zonas, r.inmuebles, 12)
    expect(dic.length).toBeGreaterThan(0)
    expect(dic.every((a) => a.amenaza === 'incendio')).toBe(true)
    const oct = alertasTemporada(r.zonas, r.inmuebles, 10)
    expect(oct.every((a) => a.amenaza !== 'incendio')).toBe(true)
    expect(oct.filter((a) => a.nivel === 'roja').length).toBeGreaterThan(0)
  })

  it('solo cuenta hogares que autorizaron mensajes y el SMS cabe en 160 caracteres', () => {
    for (const a of alertasTemporada(r.zonas, r.inmuebles, 10)) {
      expect(a.hogaresNotificables).toBeGreaterThanOrEqual(0)
      expect(a.sms.length).toBeLessThanOrEqual(160)
      expect(a.mensaje).toContain('123')
    }
  })

  it('el nivel sube con la intensidad de la temporada y los críticos', () => {
    expect(nivelAlerta(1, 5, 60)).toBe('roja')
    expect(nivelAlerta(1, 0, 20)).toBe('naranja')
    expect(nivelAlerta(0.25, 0, 20)).toBe('amarilla')
    expect(nivelAlerta(0.05, 3, 80)).toBeNull()
  })
})
