import { describe, expect, it } from 'vitest'
import inmTxt from '../../public/data/reto/inmuebles.csv?raw'
import { aplicarMapeo, fusionar, perfilar, promptMapeoIA, sugerirMapeo, validarMapeoIA } from './importar'
import { parseCSV } from './reto'

const externo = [
  { ID: 'NUEVO-1', Lat: '10,95', Lng: '-74,80', Amenaza: 'Remoción en masa', Nivel: 'Alto', Barrio: 'Loma Nueva', Muro: 'Sí', Estado: 'Malo' },
  { ID: 'INM-00001', Lat: '10.9', Lng: '-74.8', Amenaza: 'inundación', Nivel: 'media', Barrio: 'X', Muro: 'no', Estado: '' },
  { ID: '', Lat: '10.9', Lng: '-74.8', Amenaza: 'inundacion', Nivel: 'alta', Barrio: 'Sin id', Muro: '', Estado: '' },
]

describe('Importación de datos con mapeo asistido', () => {
  it('perfila columnas sin exponer la tabla (3 ejemplos y tipo)', () => {
    const p = perfilar(externo)
    expect(p.find((c) => c.columna === 'Muro')?.tipo).toBe('booleano')
    expect(p.every((c) => c.ejemplos.length <= 3)).toBe(true)
  })

  it('el mapeo por sinónimos reconoce columnas comunes', () => {
    expect(sugerirMapeo(Object.keys(externo[0]))).toMatchObject({ ID: 'id_inmueble', Lat: 'latitud', Lng: 'longitud', Amenaza: 'tipo_amenaza', Nivel: 'nivel_amenaza', Muro: 'tiene_muro_contencion' })
  })

  it('valida la propuesta de la IA: descarta campos inventados, columnas inexistentes y destinos repetidos', () => {
    const r = validarMapeoIA('Claro: {"ID":"id_inmueble","Lat":"latitud","Barrio":"barrio","Fantasma":"barrio","Estado":"riesgo_total","Lng":"latitud"}', Object.keys(externo[0]))
    expect(r.mapeo.ID).toBe('id_inmueble')
    expect(r.mapeo.Estado).toBe('estado_estructural') // lo completa el respaldo por sinónimos
    expect(r.mapeo.Lng).toBe('longitud')
    expect(r.descartados.length).toBe(3)
    expect(promptMapeoIA(perfilar(externo))[1].content).not.toContain('NUEVO-1, ')
  })

  it('normaliza valores y rechaza filas sin campos obligatorios', () => {
    const { filas, rechazadas } = aplicarMapeo(externo, sugerirMapeo(Object.keys(externo[0])))
    expect(filas[0]).toMatchObject({ latitud: '10.95', tipo_amenaza: 'deslizamiento', nivel_amenaza: 'alta', tiene_muro_contencion: 'True' })
    expect(rechazadas).toEqual([{ fila: 4, motivo: 'faltan id_inmueble' }])
  })

  it('fusiona sin conflicto silencioso: agrega nuevos, completa vacíos y registra cada diferencia', () => {
    const actuales = parseCSV(inmTxt).slice(0, 50)
    const { filas } = aplicarMapeo(externo, sugerirMapeo(Object.keys(externo[0])))
    const r = fusionar(actuales, filas)
    expect(r.agregados).toBe(1)
    expect(r.filas.length).toBe(51)
    expect(r.conflictos.length).toBeGreaterThan(0)
    expect(r.conflictos.every((c) => c.elegido === 'actual')).toBe(true) // sin visita más reciente se conserva lo actual
    const conVisita = fusionar(actuales, [{ ...filas[1], fecha_ultima_visita: '2099-01-01' }])
    expect(conVisita.conflictos.every((c) => c.elegido === 'nuevo')).toBe(true)
    expect(conVisita.actualizados).toBe(1)
  })
})
