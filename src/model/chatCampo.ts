import type { Cita } from '../data/supabase'
import type { FranjaCita } from './agendamiento'
import { chat, type Mensaje } from '../ia/qvac'

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Convierte «2026-12-11» en «viernes 11 de dic» para sonar natural al hablar con una familia. */
export function fechaHumana(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return iso
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)
  if (Number.isNaN(d.getTime())) return iso
  return `${DIAS_SEMANA[d.getDay()]} ${d.getDate()} de ${MESES_CORTO[d.getMonth()]}`
}

export function franjaHumana(f: FranjaCita, conHoras = false): string {
  if (f === 'manana') return conHoras ? 'la mañana (8 a 12)' : 'la mañana'
  return conHoras ? 'la tarde (2 a 5:30)' : 'la tarde'
}

function indiceDe(semilla: string, total: number): number {
  let h = 0
  for (let i = 0; i < semilla.length; i++) h = (h * 31 + semilla.charCodeAt(i)) >>> 0
  return h % total
}

const elegir = <T,>(lista: T[], semilla: string): T => lista[indiceDe(semilla, lista.length)]

/** Saludo inicial del bot de Previene Quilla, cálido y directo según el canal. */
export function mensajeInicialBot(c: Cita, barrio: string, tel: string, ultimaVisita?: string | null): string {
  const dia = fechaHumana(c.fecha)
  const franja = franjaHumana(c.franja, true)
  const motivo = ultimaVisita
    ? `hacer seguimiento a la visita del ${fechaHumana(ultimaVisita)}`
    : 'hacer una visita técnica preventiva gratuita'

  if (c.canal === 'WhatsApp') {
    return `¡Hola! 👋 Te escribimos de Previene Quilla. Queremos pasar por tu vivienda en ${barrio} (${c.id_inmueble}) el ${dia} en ${franja} para ${motivo}. ¿Te queda bien recibirnos?`
  }
  if (c.canal === 'SMS') {
    return `Previene Quilla: visita gratis en ${barrio} (${c.id_inmueble}) el ${dia}, ${franjaHumana(c.franja)}. Responde SI si puedes o NO para cambiar el horario.`
  }
  if (c.canal === 'Llamada') {
    return `📞 Llamando a ${tel}… —¡Hola, buenos días! Habla con el equipo de Previene Quilla. Queremos coordinar una visita gratuita en ${barrio} el ${dia} en ${franja} para ${motivo}. ¿Habrá alguien en casa?`
  }
  return `🚶 En puerta (${barrio}, ${c.id_inmueble}): —¡Buenos días, vecino! Somos de Previene Quilla. Pasamos a cuadrar una visita preventiva gratuita para el ${dia} en ${franja}. ¿Nos podría recibir?`
}

/** Respuestas naturales (nada robóticas) cuando la familia confirma la visita. */
export function respuestaFamiliaSi(c: Cita): string {
  const dia = fechaHumana(c.fecha).split(' ')[0] // ej. «viernes»
  const fr = franjaHumana(c.franja)
  if (c.canal === 'SMS') {
    return elegir(['SI, aca los espero', 'Si claro, confirmado', 'SI, perfecto gracias', 'Si puedo, aca estamos'], c.id_inmueble)
  }
  return elegir(
    [
      `Sí señor, claro que sí! Aquí los espero el ${dia} en ${fr} 👍`,
      `Dale, perfecto, ese día estoy en la casa. Cuando vengan llegando me avisan porfa.`,
      `Listo, confirmado! Qué bueno que vengan a revisar, por aquí los recibimos sin problema.`,
      `Sí, me queda súper bien en ${fr}. Acá voy a estar pendiente, ¡gracias por avisar!`,
      `Claro que sí, cuenta con eso. El ${dia} en ${fr} hay gente en la casa.`,
    ],
    `${c.id_inmueble}-${c.id}`,
  )
}

/** Respuestas naturales cuando la familia no puede en ese horario y pide reagendar. */
export function respuestaFamiliaNo(c: Cita): string {
  const fr = franjaHumana(c.franja)
  const frOtra = c.franja === 'manana' ? 'la tarde' : 'la mañana'
  if (c.canal === 'SMS') {
    return elegir(
      ['NO puedo a esa hora, mejor otro dia', `NO estoy en ${fr}, se puede en ${frOtra}?`, 'NO alcanzo, podemos cambiar el dia?'],
      c.id_inmueble,
    )
  }
  return elegir(
    [
      `Uy, en ${fr} estoy trabajando y no queda nadie en la casa 😅 ¿no la podemos pasar para otro día?`,
      `Ay, qué pena, a esa hora justo tengo una diligencia. ¿Será que la podemos cambiar?`,
      `En ${fr} casi nunca estoy acá, ¿no podrían venir mejor en ${frOtra} o al día siguiente?`,
      `Uy no alcanzo a llegar a esa hora, ¿tendrán otro espacio disponible?`,
      `Qué pena contigo, a esa hora me toca salir con los niños. ¿Podemos cuadrar otro horario?`,
    ],
    `${c.id_inmueble}-${c.id}`,
  )
}

/** Respuestas naturales cuando la familia acepta el nuevo horario reagendado. */
export function respuestaFamiliaAceptaNueva(fecha: string, franja: FranjaCita, idInmueble: string): string {
  const dia = fechaHumana(fecha)
  const fr = franjaHumana(franja)
  return elegir(
    [
      `¡Ah listo, el ${dia} en ${fr} sí me queda buenísimo! Mil gracias 🙌`,
      `De una, ese día sí estoy acá sin falta. ¡Muchas gracias!`,
      `Perfecto, así sí puedo recibirlos tranquilo. ¡Ahí los espero el ${dia}!`,
      `Listo, anotado 👍 ese horario me sirve súper bien, gracias por la paciencia.`,
    ],
    `${idInmueble}-${fecha}`,
  )
}

export function respuestaBotConfirmada(barrio: string, fecha: string, franja: FranjaCita, idInmueble: string): string {
  const dia = fechaHumana(fecha)
  const fr = franjaHumana(franja, true)
  return elegir(
    [
      `¡Súper! Quedamos listos entonces para el ${dia} en ${fr} en ${barrio} ✅ Un ratico antes te mandamos recordatorio. ¡Nos vemos!`,
      `¡Perfecto, mil gracias! Visita confirmada el ${dia} en ${fr} ✅ Recuerda que es totalmente gratuita y el equipo va identificado.`,
      `¡Anotado! ✅ Nos vemos el ${dia} en ${fr} por ${barrio}. Te avisamos 2 horas antes de llegar.`,
    ],
    `${idInmueble}-ok`,
  )
}

export function respuestaBotPropuesta(fecha: string, franja: FranjaCita, idInmueble: string): string {
  const dia = fechaHumana(fecha)
  const fr = franjaHumana(franja, true)
  return elegir(
    [
      `¡Tranquilo, cero problema! 😊 ¿Qué tal te queda el ${dia} en ${fr}? Si prefieres otro día, ajústalo abajo y lo cuadramos de una.`,
      `No te preocupes 👍 Podemos moverla para el ${dia} en ${fr}. ¿Te sirve ese espacio o eliges otra fecha abajo?`,
      `Claro que sí, la cambiamos sin problema. Te propongo el ${dia} en ${fr} — confírmame abajo o cambia el día si prefieres.`,
    ],
    `${idInmueble}-prop`,
  )
}

export function respuestaBotReagendada(barrio: string, fecha: string, franja: FranjaCita, idInmueble: string): string {
  const dia = fechaHumana(fecha)
  const fr = franjaHumana(franja, true)
  return elegir(
    [
      `¡Listo, cambiado! ✅ Te esperamos el ${dia} en ${fr} en ${barrio}. ¡Gracias por avisarnos!`,
      `¡Súper, ya quedó reagendada! ✅ Nos vemos el ${dia} en ${fr}. Te mandamos recordatorio antes de salir.`,
    ],
    `${idInmueble}-rep`,
  )
}

/** Interpreta un mensaje escrito libremente por la familia para detectar intención y preferencia de horario. */
export function interpretarMensajeFamilia(
  texto: string,
  franjaActual: FranjaCita,
): { intencion: 'confirmar' | 'reagendar'; franjaPreferida?: FranjaCita } {
  const low = texto.toLowerCase()
  const pideTarde = /\btarde\b/.test(low)
  const pideManana = /\bma[nñ]ana\b/.test(low) && !/\bpasado ma[nñ]ana\b/.test(low)
  const franjaPreferida: FranjaCita | undefined =
    pideTarde && !pideManana ? 'tarde' : pideManana && !pideTarde ? 'manana' : undefined

  const tieneNegativa = /\b(no|otro|otra|cambiar|reagendar|ocupad|trabaj|diligencia|complica|alcanzo|imposible|mejor)\b/.test(low)
  const tieneAfirmativa = /\b(si|sí|claro|listo|confirmo|ok|dale|perfecto|bueno|excelente|de una|espero)\b/.test(low)

  if (tieneNegativa && !/\bsi[,!\s]+(puedo|claro|confirmo|espero)\b/.test(low)) {
    return { intencion: 'reagendar', franjaPreferida: franjaPreferida ?? (franjaActual === 'manana' ? 'tarde' : 'manana') }
  }
  if (tieneAfirmativa) return { intencion: 'confirmar' }
  return { intencion: 'reagendar', franjaPreferida }
}

/**
 * Genera la respuesta del bot usando el asistente local QVAC (Qwen3 4B) si está encendido;
 * si no responde en pocos segundos o no está corriendo, devuelve el respaldo natural sin demora.
 */
export async function responderBotConQvac(params: {
  iaLista: boolean
  contexto: string
  mensajeFamilia: string
  respaldo: string
  alEscribir?: (texto: string) => void
}): Promise<string> {
  const { iaLista, contexto, mensajeFamilia, respaldo, alEscribir } = params
  if (!iaLista) return respaldo
  try {
    const mensajes: Mensaje[] = [
      {
        role: 'system',
        content:
          'Eres el bot de WhatsApp de Previene Quilla (Alcaldía de Barranquilla). Respondes con tono cercano, respetuoso y natural colombiano (máximo 2 frases cortas, sin saludos largos ni lenguaje robótico). Nunca inventes fechas distintas a las del contexto. Contexto: ' +
          contexto,
      },
      { role: 'user', content: mensajeFamilia },
    ]
    const res = await chat(mensajes, [], alEscribir, AbortSignal.timeout(4500))
    const limpio = res.mensaje.content?.trim()
    return limpio && limpio.length >= 12 ? limpio : respaldo
  } catch {
    return respaldo
  }
}
