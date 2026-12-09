import { AMENAZA_LABEL, MEDIDA_LABEL, NIVEL_LABEL } from '../data/schema'
import type { InmuebleEvaluado } from './prioritize'

export type CanalContacto = 'Visita presencial' | 'Llamada' | 'WhatsApp' | 'SMS'
export type UrgenciaCita = 'inmediata' | 'prioritaria' | 'programada'
export type FranjaCita = 'manana' | 'tarde'
export type CriterioOrdenCampo = 'riesgo' | 'vuln_social' | 'vuln_fisica' | 'sin_visita'

export const CANALES_CONTACTO: CanalContacto[] = ['Visita presencial', 'Llamada', 'WhatsApp', 'SMS']

export const URGENCIA_LABEL: Record<UrgenciaCita, string> = {
  inmediata: 'Inmediata (≤ 48 h)',
  prioritaria: 'Prioritaria (≤ 7 días)',
  programada: 'Programada (≤ 30 días)',
}

export const URGENCIA_COLOR: Record<UrgenciaCita, string> = {
  inmediata: '#ef4444',
  prioritaria: '#fb923c',
  programada: '#38bdf8',
}

export interface PuntajeCanal {
  canal: CanalContacto
  puntaje: number
  permitido: boolean
  motivo: string
}

export interface RecomendacionAgente {
  canalOptimo: CanalContacto
  canalRespaldo: CanalContacto | null
  urgencia: UrgenciaCita
  plazoDias: number
  franjaSugerida: FranjaCita
  motivoVisita: string
  razon: string
  guion: string
  autorizadoDigital: boolean
  puntajes: PuntajeCanal[]
}

const clamp100 = (n: number) => Math.max(0, Math.min(100, Math.round(n)))

/**
 * Agente determinista de agendamiento de citas de campo.
 * Analiza el resultado final del sistema (riesgo, Vf, Vs, medida, datos faltantes),
 * el perfil socioeconómico (estrato, SISBÉN, IPM), la demografía (adultos mayores, discapacidad)
 * y la autorización de notificaciones (Ley 1581 de 2012) para recomendar el canal óptimo.
 */
export function recomendarAgendamiento(e: InmuebleEvaluado): RecomendacionAgente {
  const i = e.inmueble
  const r = e.riesgo
  const rt = i.reto

  // 1. Filtro legal (Ley 1581 de 2012): sin autorización de notificaciones, solo visita presencial
  const autorizadoDigital = rt ? rt.hogares_notificables > 0 : true

  // 2. Urgencia y motivo técnico de la cita
  const sinDato = rt ? rt.imputado.length > 0 : false
  const nuevaSinVisita = !!(rt?.construccion_nueva && !rt.ultima_visita)
  const nuncaVisitado = rt ? rt.ultima_visita === null : false

  let urgencia: UrgenciaCita = 'programada'
  let plazoDias = 30
  if (r.nivel === 'critico') {
    urgencia = 'inmediata'
    plazoDias = 2
  } else if (r.nivel === 'alto' || nuevaSinVisita || (sinDato && r.score >= 35)) {
    urgencia = 'prioritaria'
    plazoDias = 7
  }

  const motivos: string[] = []
  if (r.nivel === 'critico') motivos.push(`riesgo crítico (${r.score.toFixed(1)})`)
  else if (r.nivel === 'alto') motivos.push(`riesgo alto (${r.score.toFixed(1)})`)
  if (nuevaSinVisita) motivos.push('construcción nueva 2026 sin inspección')
  if (sinDato && rt) motivos.push(`verificar datos faltantes (${rt.imputado.join(', ')})`)
  if (nuncaVisitado && !nuevaSinVisita) motivos.push('sin visita técnica registrada')
  if (!motivos.length) motivos.push(`seguimiento preventivo (${MEDIDA_LABEL[e.medida].toLowerCase()})`)
  const motivoVisita = motivos[0][0].toUpperCase() + motivos[0].slice(1) + (motivos.length > 1 ? ` · ${motivos.slice(1).join(' · ')}` : '')

  // 3. Señales socioeconómicas y demográficas
  const sisbenAlto = rt ? rt.sisben >= 0.75 || rt.hogares_sisben_a > 0 : i.ipm >= 0.5
  const sisbenMedio = rt ? !sisbenAlto && rt.sisben >= 0.45 : !sisbenAlto && i.ipm >= 0.25
  const perfilEstratoBajo = i.estrato <= 1 || sisbenAlto
  const perfilEstratoMedioBajo = !perfilEstratoBajo && (i.estrato === 2 || sisbenMedio)
  const brechaDigital = rt ? rt.adultos_mayores > 0 || rt.discapacidad > 0 : i.dependientes >= 0.35

  // Puntajes base por canal según perfil socioeconómico
  const scores: Record<CanalContacto, number> = {
    'Visita presencial': perfilEstratoBajo ? 34 : perfilEstratoMedioBajo ? 18 : 8,
    Llamada: perfilEstratoBajo ? 28 : perfilEstratoMedioBajo ? 24 : 22,
    WhatsApp: perfilEstratoBajo ? 14 : perfilEstratoMedioBajo ? 34 : 42,
    SMS: perfilEstratoBajo ? 18 : perfilEstratoMedioBajo ? 16 : 20,
  }
  const notasCanal: Record<CanalContacto, string[]> = {
    'Visita presencial': [],
    Llamada: [],
    WhatsApp: [],
    SMS: [],
  }

  if (perfilEstratoBajo) {
    notasCanal['Visita presencial'].push(`estrato ${i.estrato}${rt?.hogares_sisben_a ? ' / SISBÉN A' : ''}`)
    notasCanal.Llamada.push('voz directa sin plan de datos')
  } else if (perfilEstratoMedioBajo) {
    notasCanal.WhatsApp.push(`alta adopción en estrato ${i.estrato}`)
    notasCanal.Llamada.push('confirmación directa')
  } else {
    notasCanal.WhatsApp.push(`coordinación ágil en estrato ${i.estrato}`)
    notasCanal.SMS.push('recordatorio rápido')
  }

  // Ajuste por adultos mayores / discapacidad (menos fricción en llamada o visita)
  if (brechaDigital) {
    scores['Visita presencial'] += 18
    scores.Llamada += 18
    scores.WhatsApp -= 8
    notasCanal['Visita presencial'].push('adultos mayores o discapacidad en el hogar')
    notasCanal.Llamada.push('trato directo por adultos mayores o discapacidad')
  }

  // Ajuste por nivel de riesgo y necesidad de inspección física
  if (r.nivel === 'critico') {
    scores['Visita presencial'] += 24
    scores.Llamada += 16
    notasCanal['Visita presencial'].push('riesgo crítico requiere contacto efectivo')
    notasCanal.Llamada.push('urgencia inmediata')
  } else if (r.nivel === 'alto') {
    scores['Visita presencial'] += 10
    scores.Llamada += 12
    scores.WhatsApp += 10
  }
  if (sinDato || nuevaSinVisita || nuncaVisitado) {
    scores['Visita presencial'] += 14
    notasCanal['Visita presencial'].push('requiere levantamiento técnico en sitio')
  }

  // Preferencia declarada por los hogares que autorizaron notificaciones
  if (rt && rt.hogares_notificables > 0) {
    for (const canal of CANALES_CONTACTO) {
      const n = rt.canales[canal] ?? 0
      if (n > 0) {
        const frac = n / rt.hogares_notificables
        scores[canal] += Math.round(35 * frac)
        notasCanal[canal].push(`preferido por ${n} de ${rt.hogares_notificables} hogar${rt.hogares_notificables === 1 ? '' : 'es'}`)
      }
    }
  }

  // Construir ranking final aplicando restricción Ley 1581
  const puntajes: PuntajeCanal[] = CANALES_CONTACTO.map((canal) => {
    const permitido = canal === 'Visita presencial' || autorizadoDigital
    const puntaje = permitido ? clamp100(scores[canal]) : 0
    const motivo = !permitido
      ? 'Bloqueado: sin autorización de notificaciones (Ley 1581)'
      : notasCanal[canal].length
        ? notasCanal[canal].join(' · ')
        : 'Canal disponible'
    return { canal, puntaje, permitido, motivo }
  }).sort((a, b) => b.puntaje - a.puntaje)

  const canalOptimo = puntajes[0].canal
  const respaldo = puntajes.find((p) => p.canal !== canalOptimo && p.permitido && p.puntaje > 0)
  const canalRespaldo = respaldo ? respaldo.canal : null

  const franjaSugerida: FranjaCita = brechaDigital || perfilEstratoBajo ? 'manana' : 'tarde'

  const razon = !autorizadoDigital
    ? 'Ningún hogar del inmueble autorizó notificaciones digitales (Ley 1581 de 2012): se programa visita presencial directa.'
    : `Se recomienda ${canalOptimo} (${puntajes[0].motivo})${canalRespaldo ? `; respaldo por ${canalRespaldo} si no responde` : ''}.`

  const amenazaTxt = AMENAZA_LABEL[i.amenaza_tipo].toLowerCase()
  const nivelTxt = NIVEL_LABEL[r.nivel].toLowerCase()
  const franjaTxt = franjaSugerida === 'manana' ? 'en la mañana (8:00–12:00)' : 'en la tarde (14:00–17:30)'

  const guion =
    canalOptimo === 'Visita presencial'
      ? `Visita técnica preventiva a ${i.id} (${i.barrio}): presentar ficha de riesgo ${nivelTxt} por ${amenazaTxt}, verificar estado de la vivienda y acordar medida de ${MEDIDA_LABEL[e.medida].toLowerCase()}.`
      : canalOptimo === 'Llamada'
        ? `Buenos días, le llamamos del equipo de Gestión del Riesgo de Barranquilla. Su vivienda en ${i.barrio} está priorizada por riesgo ${nivelTxt} de ${amenazaTxt}. Queremos agendar una visita técnica gratuita ${franjaTxt} para revisar medidas de protección.`
        : canalOptimo === 'WhatsApp'
          ? `Hola 👋, somos el equipo de Barranquilla Previene. Priorizamos tu vivienda (${i.id}, ${i.barrio}) por riesgo ${nivelTxt} de ${amenazaTxt}. ¿Podemos agendar una visita técnica gratuita ${franjaTxt}? Responde SÍ para confirmar.`
          : `Barranquilla Previene: visita tecnica prioritaria en ${i.barrio} (${i.id}) por riesgo ${nivelTxt} de ${amenazaTxt}. Sugerimos horario ${franjaTxt}. Confirme al responder SI.`

  return {
    canalOptimo,
    canalRespaldo,
    urgencia,
    plazoDias,
    franjaSugerida,
    motivoVisita,
    razon,
    guion,
    autorizadoDigital,
    puntajes,
  }
}

/** Ordena los inmuebles para la cola operativa del funcionario de campo. */
export function ordenarColaCampo(inmuebles: InmuebleEvaluado[], criterio: CriterioOrdenCampo): InmuebleEvaluado[] {
  const prioridadVisita = (e: InmuebleEvaluado) => {
    const rt = e.inmueble.reto
    if (!rt) return 0
    if (rt.construccion_nueva && !rt.ultima_visita) return 3
    if (rt.imputado.length > 0) return 2
    if (rt.ultima_visita === null) return 1
    return 0
  }
  return [...inmuebles].sort((a, b) => {
    if (criterio === 'vuln_social') return b.riesgo.Vs - a.riesgo.Vs || b.riesgo.score - a.riesgo.score
    if (criterio === 'vuln_fisica') return b.riesgo.Vf - a.riesgo.Vf || b.riesgo.score - a.riesgo.score
    if (criterio === 'sin_visita') return prioridadVisita(b) - prioridadVisita(a) || b.riesgo.score - a.riesgo.score
    return b.riesgo.score - a.riesgo.score || b.inmueble.personas - a.inmueble.personas
  })
}

export type EventoComunicacion = 'agendada' | 'confirmada' | 'reprogramada' | 'no_contactado' | 'realizada' | 'cambio_canal'

export interface SimulacionEnvio {
  id: string
  id_inmueble: string
  barrio: string
  evento: EventoComunicacion
  canal: CanalContacto
  destino: string
  estadoEntrega: string
  mensaje: string
  hora: string
  siguienteAccion?: string
}

/** Genera un teléfono enmascarado determinista para modo demo cuando no hay sesión de Supabase. */
export function telefonoSimulado(idInmueble: string): string {
  let h = 0
  for (let k = 0; k < idInmueble.length; k++) h = (h * 31 + idInmueble.charCodeAt(k)) % 10000
  const prefijos = ['300', '301', '310', '315', '320']
  const pref = prefijos[h % prefijos.length]
  const ult = String(1000 + (h % 9000)).slice(-4)
  return `+57 ${pref}***${ult}`
}

/**
 * Simula el envío de un mensaje o acción de contacto por el canal elegido
 * para cada evento del ciclo de vida de la cita (agendamiento, confirmación,
 * reprogramación, no contactado, cambio de canal o visita realizada).
 */
export function simularComunicacion(params: {
  id_inmueble: string
  barrio: string
  canal: CanalContacto
  evento: EventoComunicacion
  fecha: string
  franja: FranjaCita
  telefono?: string | null
  notaPersonalizada?: string
  canalRespaldo?: CanalContacto | null
}): SimulacionEnvio {
  const { id_inmueble, barrio, canal, evento, fecha, franja, telefono, notaPersonalizada, canalRespaldo } = params
  const franjaTxt = franja === 'manana' ? 'mañana (8:00–12:00)' : 'tarde (14:00–17:30)'
  const tel = telefono?.trim() || telefonoSimulado(id_inmueble)
  const esCelular = canal === 'WhatsApp' || canal === 'SMS' || canal === 'Llamada'
  const destino = esCelular ? tel : `Predio ${id_inmueble} · ${barrio} (puerta a puerta)`

  let mensaje = ''
  if (evento === 'agendada') {
    if (canal === 'WhatsApp') {
      mensaje =
        notaPersonalizada?.trim() ||
        `Hola 👋, somos Barranquilla Previene. Agendamos tu visita técnica preventiva para el ${fecha} en la ${franjaTxt} (${id_inmueble}, ${barrio}). Responde SÍ para confirmar o CAMBIAR para otra hora.`
    } else if (canal === 'SMS') {
      mensaje = `Barranquilla Previene: cita preventiva ${id_inmueble} (${barrio}) el ${fecha}, ${franjaTxt}. Responda SI para confirmar.`
    } else if (canal === 'Llamada') {
      mensaje = `Guion de llamada a ${tel}: «Buenos días, Gestión del Riesgo de Barranquilla. Confirmamos visita técnica gratuita el ${fecha} en la ${franjaTxt} para su vivienda en ${barrio}.»`
    } else {
      mensaje = `Orden de visita presencial generada para ${id_inmueble} (${barrio}) el ${fecha}, ${franjaTxt}. Entregar volante preventivo y ficha de riesgo a la familia.`
    }
  } else if (evento === 'confirmada') {
    mensaje = esCelular
      ? `Confirmación recibida vía ${canal} (${tel}): familia confirma disponibilidad para el ${fecha} en la ${franjaTxt}. Recordatorio automático programado 2 h antes.`
      : `Visita presencial confirmada con líder comunitario / residente en ${barrio} para el ${fecha} (${franjaTxt}).`
  } else if (evento === 'reprogramada') {
    mensaje = esCelular
      ? `Aviso de reprogramación enviado por ${canal} a ${tel}: nueva fecha ${fecha} en la ${franjaTxt} para ${id_inmueble} (${barrio}).`
      : `Hoja de ruta actualizada: visita presencial reprogramada para ${id_inmueble} (${barrio}) el ${fecha} (${franjaTxt}).`
  } else if (evento === 'cambio_canal') {
    mensaje = esCelular
      ? `Reintento de contacto por nuevo canal (${canal} → ${tel}): recordamos su visita preventiva el ${fecha} en la ${franjaTxt} (${id_inmueble}).`
      : `Escalamiento a visita presencial directa en ${id_inmueble} (${barrio}) para el ${fecha} (${franjaTxt}).`
  } else if (evento === 'no_contactado') {
    mensaje = esCelular
      ? `Sin respuesta por ${canal} (${tel}) tras intento de agendamiento para ${id_inmueble}.`
      : `Vivienda cerrada en intento presencial (${id_inmueble}, ${barrio}). Se dejó aviso impreso bajo puerta.`
  } else {
    mensaje = esCelular
      ? `Resumen post-visita enviado por ${canal} a ${tel}: gracias por recibir al equipo técnico en ${barrio}. Se actualizó la evaluación de riesgo de ${id_inmueble}.`
      : `Visita técnica completada en sitio (${id_inmueble}, ${barrio}) y ficha preventiva entregada en mano a la familia.`
  }

  const estadoEntrega =
    evento === 'no_contactado'
      ? canal === 'Llamada'
        ? 'No contestó / buzón de voz (simulado)'
        : canal === 'Visita presencial'
          ? 'Sin residente · aviso dejado en puerta (simulado)'
          : 'Sin respuesta tras 24 h (simulado)'
      : canal === 'WhatsApp'
        ? '✓✓ Entregado y leído en WhatsApp (simulado)'
        : canal === 'SMS'
          ? '✓ SMS entregado vía operador móvil (simulado)'
          : canal === 'Llamada'
            ? '✓ Llamada conectada · 01:08 (simulado)'
            : '✓ Orden asignada a ruta de campo (simulado)'

  const siguienteAccion =
    evento === 'no_contactado' && canalRespaldo
      ? `Sugerencia del agente: escalar a canal de respaldo (${canalRespaldo}).`
      : undefined

  return {
    id: `SIM-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    id_inmueble,
    barrio,
    evento,
    canal,
    destino,
    estadoEntrega,
    mensaje,
    hora: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    siguienteAccion,
  }
}
