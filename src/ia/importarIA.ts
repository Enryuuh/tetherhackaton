/**
 * Importación asistida por la IA local (QVAC): la IA propone el mapeo de columnas y el código lo valida, normaliza
 * y fusiona sin conflicto silencioso (src/data/importar.ts). Lista para conectar a un botón «Importar datos».
 * Solo se envía a QVAC el perfil de columnas (nombre, tipo y 3 ejemplos), nunca la tabla ni datos de hogares.
 */
import { aplicarMapeo, fusionar, perfilar, promptMapeoIA, sugerirMapeo, validarMapeoIA, type ResultadoFusion } from '../data/importar'
import type { Fila } from '../data/reto'
import { chat, textoVisible } from './qvac'

export interface ResultadoImportacion extends ResultadoFusion {
  mapeo: Record<string, string>
  origenMapeo: 'ia' | 'sinonimos'
  descartadosIA: string[]
  rechazadas: { fila: number; motivo: string }[]
}

export async function importarConIA(actuales: Fila[], nuevas: Fila[]): Promise<ResultadoImportacion> {
  const columnas = nuevas.length ? Object.keys(nuevas[0]) : []
  let mapeo = sugerirMapeo(columnas)
  let origenMapeo: ResultadoImportacion['origenMapeo'] = 'sinonimos'
  let descartadosIA: string[] = []
  try {
    const { mensaje } = await chat(promptMapeoIA(perfilar(nuevas)), [])
    const v = validarMapeoIA(textoVisible(mensaje.content ?? ''), columnas)
    mapeo = v.mapeo
    descartadosIA = v.descartados
    origenMapeo = 'ia'
  } catch {
    // QVAC apagado: se usa el mapeo por sinónimos
  }
  const { filas, rechazadas } = aplicarMapeo(nuevas, mapeo)
  return { ...fusionar(actuales, filas), mapeo, origenMapeo, descartadosIA, rechazadas }
}
