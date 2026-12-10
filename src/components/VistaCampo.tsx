import { useEffect, useMemo, useRef, useState } from 'react'
import { AMENAZA_LABEL, claveZona, NIVEL_COLOR, NIVEL_LABEL, type Nivel } from '../data/schema'
import type { Fila } from '../data/reto'
import type { Cita, EstadoCita } from '../data/supabase'
import {
  CANALES_CONTACTO,
  ordenarColaCampo,
  recomendarAgendamiento,
  simularComunicacion,
  telefonoSimulado,
  type CanalContacto,
  type CriterioOrdenCampo,
  type FranjaCita,
} from '../model/agendamiento'
import {
  fechaHumana,
  franjaHumana,
  interpretarMensajeFamilia,
  mensajeInicialBot,
  responderBotConQvac,
  respuestaBotConfirmada,
  respuestaBotPropuesta,
  respuestaBotReagendada,
  respuestaFamiliaAceptaNueva,
  respuestaFamiliaNo,
  respuestaFamiliaSi,
} from '../model/chatCampo'
import { estadoQvac } from '../ia/qvac'
import type { InmuebleEvaluado } from '../model/prioritize'
import { fmt1 } from './format'

interface Props {
  inmuebles: InmuebleEvaluado[]
  hogares: Fila[]
  citas: Cita[]
  sesionEmail?: string | null
  onVerEnMapa: (zona: string, id: string) => void
  onAgendar: (c: Omit<Cita, 'id' | 'estado'>) => Promise<Cita>
  onActualizarCita: (id: number, cambios: Partial<Pick<Cita, 'estado' | 'fecha' | 'franja' | 'canal' | 'notas'>>) => Promise<void>
}

type ModoSeleccion = 'inmueble' | 'zona'
type AlcanceZona = 'criticos' | 'prioritarios' | 'sin_visita' | 'pendientes'
type FaseChat = 'enviando' | 'esperando' | 'reagendar' | 'confirmada' | 'reprogramada' | 'sin_respuesta'

interface MensajeChat {
  id: string
  de: 'bot' | 'familia' | 'sistema'
  texto: string
  hora: string
}

interface SesionChat {
  cita: Cita
  barrio: string
  telefono: string
  hogarId?: string
  respaldo: CanalContacto
  fase: FaseChat
  escribiendo: 'bot' | 'familia' | null
  mensajes: MensajeChat[]
  propuestaFecha: string
  propuestaFranja: FranjaCita
}

const CRITERIOS: { id: CriterioOrdenCampo; label: string }[] = [
  { id: 'riesgo', label: 'Mayor riesgo' },
  { id: 'vuln_social', label: 'Vuln. social' },
  { id: 'vuln_fisica', label: 'Vuln. física' },
  { id: 'sin_visita', label: 'Sin visita' },
]

const NIVELES_FILTRO: Nivel[] = ['critico', 'alto', 'medio']

const ESTADO_LABEL: Record<EstadoCita, string> = {
  agendada: 'Agendada',
  confirmada: 'Confirmada',
  realizada: 'Realizada',
  reprogramada: 'Reprogramada',
  no_contactado: 'Sin respuesta',
  cancelada: 'Cancelada',
}

const CANAL_ICONO: Record<CanalContacto, string> = {
  WhatsApp: '💬',
  SMS: '📩',
  Llamada: '📞',
  'Visita presencial': '🚶',
}

const CANAL_CORTO: Record<CanalContacto, string> = {
  WhatsApp: 'WhatsApp',
  SMS: 'SMS',
  Llamada: 'Llamada',
  'Visita presencial': 'Presencial',
}

const CANAL_CLASE: Record<CanalContacto, string> = {
  WhatsApp: 'wa',
  SMS: 'sms',
  Llamada: 'tel',
  'Visita presencial': 'vis',
}

const mananaIso = () => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

const siguienteDia = (fechaIso: string) => {
  const d = new Date(`${fechaIso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return mananaIso()
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

const horaActual = () =>
  new Date().toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

const nombreZonaLimpio = (z: string) => z.replace(/^Z[A-Z]-\d+\s*/, '')
const codigoZona = (z: string) => z.match(/^(Z[A-Z]-\d+)/)?.[1] ?? ''

/**
 * Vista minimalista del Funcionario de Campo:
 * - Permite elegir y agendar visitas por inmueble individual (o lote) y por zona completa.
 * - Al agendar, abre un chat interactivo realista acorde al canal (WhatsApp, SMS, Llamada o Presencial)
 *   con el número del sample, animación de escritura del bot y respuestas simuladas de la familia
 *   (confirmación o negativa con reagendamiento inmediato).
 */
export default function VistaCampo({ inmuebles, hogares, citas, sesionEmail, onVerEnMapa, onAgendar, onActualizarCita }: Props) {
  const [modo, setModo] = useState<ModoSeleccion>('inmueble')
  const [nivel, setNivel] = useState<Nivel | ''>('')
  const [zonaFiltro, setZonaFiltro] = useState('')
  const [criterio, setCriterio] = useState<CriterioOrdenCampo>('riesgo')
  const [minScore, setMinScore] = useState(0)
  const [maxScore, setMaxScore] = useState(100)
  const [soloSinCita, setSoloSinCita] = useState(false)
  const [soloSinVisita, setSoloSinVisita] = useState(false)
  const [buscar, setBuscar] = useState('')
  const [limite, setLimite] = useState(50)

  // Selección (por inmueble o por zona)
  const [seleccionados, setSeleccionados] = useState<string[]>([])
  const [zonaActiva, setZonaActiva] = useState('')
  const [alcanceZona, setAlcanceZona] = useState<AlcanceZona>('criticos')

  // Formulario compacto de cita
  const [fecha, setFecha] = useState(mananaIso)
  const [franja, setFranja] = useState<FranjaCita>('manana')
  const [metodo, setMetodo] = useState<'agente' | CanalContacto>('agente')
  const [guardando, setGuardando] = useState(false)

  // Panel derecho: Agendar (formulario + chat en vivo) | Citas
  const [panelDer, setPanelDer] = useState<'agendar' | 'citas'>('agendar')
  const [loteCitas, setLoteCitas] = useState<Cita[]>([])
  const [chat, setChat] = useState<SesionChat | null>(null)
  const [textoLibre, setTextoLibre] = useState('')
  const [iaLista, setIaLista] = useState(false)

  const timersRef = useRef<number[]>([])
  const chatEndRef = useRef<HTMLDivElement | null>(null)

  // Al abrir el chat, detecta en silencio si el bot local QVAC está corriendo para redactar respuestas en vivo
  const chatAbierto = chat !== null
  useEffect(() => {
    if (!chatAbierto || iaLista) return
    let vivo = true
    estadoQvac().then((r) => vivo && setIaLista(r.ok))
    return () => {
      vivo = false
    }
  }, [chatAbierto, iaLista])

  const limpiarTimers = () => {
    for (const t of timersRef.current) window.clearTimeout(t)
    timersRef.current = []
  }

  const programar = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms)
    timersRef.current.push(id)
  }

  useEffect(() => () => limpiarTimers(), [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [chat?.mensajes.length, chat?.escribiendo, chat?.fase])

  // Teléfonos reales del sample (cuando hay sesión Supabase) con respaldo determinista en modo demo
  const datosHogarPorInm = useMemo(() => {
    const m = new Map<string, { tel: string; idHogar: string }>()
    for (const h of hogares) {
      if (!h.id_inmueble || m.has(h.id_inmueble)) continue
      if (h.acepta_notificaciones === 'True' && h.telefono_enmascarado) {
        m.set(h.id_inmueble, { tel: h.telefono_enmascarado, idHogar: h.id_hogar ?? '' })
      }
    }
    return m
  }, [hogares])

  const telefonoDe = (id: string) => datosHogarPorInm.get(id)?.tel ?? telefonoSimulado(id)
  const hogarIdDe = (id: string) => datosHogarPorInm.get(id)?.idHogar || undefined

  const citasPorInm = useMemo(() => {
    const m = new Map<string, Cita>()
    for (const c of citas) if (c.estado !== 'cancelada' && !m.has(c.id_inmueble)) m.set(c.id_inmueble, c)
    return m
  }, [citas])

  const porId = useMemo(() => new Map(inmuebles.map((e) => [e.inmueble.id, e])), [inmuebles])
  const ordenados = useMemo(() => ordenarColaCampo(inmuebles, criterio), [inmuebles, criterio])

  // Resumen por zona para la vista «Por zona»
  const resumenZonas = useMemo(() => {
    const m = new Map<
      string,
      {
        zona: string
        amenaza: string
        total: number
        criticos: number
        altos: number
        sinVisita: number
        sinCita: number
        items: InmuebleEvaluado[]
        canales: Record<CanalContacto, number>
      }
    >()
    for (const e of ordenados) {
      if (e.inmueble.amenaza_tipo === 'ninguna') continue
      const k = claveZona(e.inmueble)
      const r = m.get(k) ?? {
        zona: k,
        amenaza: AMENAZA_LABEL[e.inmueble.amenaza_tipo],
        total: 0,
        criticos: 0,
        altos: 0,
        sinVisita: 0,
        sinCita: 0,
        items: [],
        canales: { WhatsApp: 0, SMS: 0, Llamada: 0, 'Visita presencial': 0 },
      }
      r.total++
      if (e.riesgo.nivel === 'critico') r.criticos++
      if (e.riesgo.nivel === 'alto') r.altos++
      if (e.inmueble.reto && !e.inmueble.reto.ultima_visita) r.sinVisita++
      if (!citasPorInm.has(e.inmueble.id)) r.sinCita++
      const rec = recomendarAgendamiento(e)
      r.canales[rec.canalOptimo]++
      r.items.push(e)
      m.set(k, r)
    }
    return [...m.values()]
      .map((z) => {
        const canalDom = (Object.entries(z.canales) as [CanalContacto, number][]).sort((a, b) => b[1] - a[1])[0][0]
        return { ...z, canalDom }
      })
      .sort((a, b) => b.criticos - a.criticos || b.altos - a.altos)
  }, [ordenados, citasPorInm])

  const q = buscar.trim().toLowerCase()

  const zonasFiltradas = useMemo(
    () => (q ? resumenZonas.filter((z) => z.zona.toLowerCase().includes(q) || z.amenaza.toLowerCase().includes(q)) : resumenZonas),
    [resumenZonas, q],
  )

  const filtrados = useMemo(
    () =>
      ordenados.filter((e) => {
        const sc = e.riesgo.score
        if (nivel && e.riesgo.nivel !== nivel) return false
        if (zonaFiltro && claveZona(e.inmueble) !== zonaFiltro) return false
        if (sc < minScore || sc > maxScore) return false
        if (soloSinCita && citasPorInm.has(e.inmueble.id)) return false
        if (soloSinVisita && e.inmueble.reto?.ultima_visita) return false
        if (q && !e.inmueble.id.toLowerCase().includes(q) && !e.inmueble.barrio.toLowerCase().includes(q)) return false
        return true
      }),
    [ordenados, nivel, zonaFiltro, minScore, maxScore, soloSinCita, soloSinVisita, citasPorInm, q],
  )

  const selSet = useMemo(() => new Set(seleccionados), [seleccionados])
  const selEvaluados = useMemo(
    () => seleccionados.map((id) => porId.get(id)).filter((x): x is InmuebleEvaluado => !!x),
    [seleccionados, porId],
  )

  const zonaElegida = useMemo(
    () => resumenZonas.find((z) => z.zona === zonaActiva) ?? resumenZonas[0] ?? null,
    [resumenZonas, zonaActiva],
  )

  // Inmuebles objetivo cuando el funcionario agenda una zona completa
  const objetivoZona = useMemo(() => {
    if (!zonaElegida) return []
    const sinCita = zonaElegida.items.filter((e) => !citasPorInm.has(e.inmueble.id))
    const base = sinCita.length ? sinCita : zonaElegida.items
    if (alcanceZona === 'criticos') {
      const cr = base.filter((e) => e.riesgo.nivel === 'critico')
      return cr.length ? cr : base.slice(0, 5)
    }
    if (alcanceZona === 'prioritarios') {
      const pr = base.filter((e) => e.riesgo.nivel === 'critico' || e.riesgo.nivel === 'alto')
      return pr.length ? pr : base.slice(0, 8)
    }
    if (alcanceZona === 'sin_visita') {
      const sv = base.filter((e) => !e.inmueble.reto?.ultima_visita)
      return sv.length ? sv : base.slice(0, 5)
    }
    return base
  }, [zonaElegida, alcanceZona, citasPorInm])

  const focoInm = selEvaluados[0] ?? filtrados[0] ?? null
  const objetivoActual = modo === 'zona' ? objetivoZona : selEvaluados.length ? selEvaluados : focoInm ? [focoInm] : []
  const foco = objetivoActual[0] ?? null
  const recFoco = foco ? recomendarAgendamiento(foco) : null

  const conteosNivel = useMemo(() => {
    const c: Record<Nivel, number> = { critico: 0, alto: 0, medio: 0, bajo: 0 }
    for (const e of inmuebles) c[e.riesgo.nivel]++
    return c
  }, [inmuebles])

  const totalSinVisita = useMemo(
    () => inmuebles.filter((e) => e.inmueble.reto && !e.inmueble.reto.ultima_visita).length,
    [inmuebles],
  )

  const toggleSel = (id: string) => {
    setSeleccionados((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    setPanelDer('agendar')
  }

  // Abre el simulador de chat interactivo para una cita específica (recién creada o existente)
  const abrirChatDeCita = (c: Cita, animarEnvio: boolean) => {
    limpiarTimers()
    const ev = porId.get(c.id_inmueble)
    const rec = ev ? recomendarAgendamiento(ev) : null
    const barrio = ev?.inmueble.barrio ?? 'Barranquilla'
    const tel = telefonoDe(c.id_inmueble)
    const hogarId = hogarIdDe(c.id_inmueble)
    const respaldo = rec?.puntajes.find((p) => p.canal !== c.canal && p.permitido)?.canal ?? 'Visita presencial'
    const propuestaFecha = siguienteDia(c.fecha)
    const propuestaFranja: FranjaCita = c.franja === 'manana' ? 'tarde' : 'manana'
    const textoBot = mensajeInicialBot(c, barrio, tel, ev?.inmueble.reto?.ultima_visita)

    setPanelDer('agendar')
    setTextoLibre('')

    if (!animarEnvio) {
      const faseInicial: FaseChat =
        c.estado === 'confirmada' || c.estado === 'realizada'
          ? 'confirmada'
          : c.estado === 'reprogramada'
            ? 'reprogramada'
            : c.estado === 'no_contactado'
              ? 'sin_respuesta'
              : 'esperando'
      const msgs: MensajeChat[] = [{ id: `${c.id}-bot-0`, de: 'bot', texto: textoBot, hora: horaActual() }]
      if (faseInicial === 'confirmada') {
        msgs.push({ id: `${c.id}-fam-ok`, de: 'familia', texto: respuestaFamiliaSi(c), hora: horaActual() })
        msgs.push({ id: `${c.id}-bot-ok`, de: 'bot', texto: respuestaBotConfirmada(barrio, c.fecha, c.franja, c.id_inmueble), hora: horaActual() })
      } else if (faseInicial === 'reprogramada') {
        msgs.push({ id: `${c.id}-bot-rep`, de: 'bot', texto: respuestaBotReagendada(barrio, c.fecha, c.franja, c.id_inmueble), hora: horaActual() })
      } else if (faseInicial === 'sin_respuesta') {
        msgs.push({ id: `${c.id}-sys-nr`, de: 'sistema', texto: `Sin respuesta por ${c.canal}. Puedes escalar a ${respaldo}.`, hora: horaActual() })
      }
      setChat({ cita: c, barrio, telefono: tel, hogarId, respaldo, fase: faseInicial, escribiendo: null, mensajes: msgs, propuestaFecha, propuestaFranja })
      return
    }

    setChat({
      cita: c,
      barrio,
      telefono: tel,
      hogarId,
      respaldo,
      fase: 'enviando',
      escribiendo: 'bot',
      mensajes: [],
      propuestaFecha,
      propuestaFranja,
    })

    programar(() => {
      setChat((prev) => {
        if (!prev || prev.cita.id !== c.id) return prev
        return {
          ...prev,
          fase: 'esperando',
          escribiendo: null,
          mensajes: [{ id: `${c.id}-bot-1`, de: 'bot', texto: textoBot, hora: horaActual() }],
        }
      })
    }, 680)
  }

  const agendarObjetivo = async () => {
    if (!objetivoActual.length || !fecha) return
    setGuardando(true)
    const creadas: Cita[] = []
    try {
      for (const e of objetivoActual) {
        const rec = recomendarAgendamiento(e)
        const canalElegido: CanalContacto =
          metodo === 'agente'
            ? rec.canalOptimo
            : !rec.autorizadoDigital && metodo !== 'Visita presencial'
              ? 'Visita presencial'
              : metodo
        const sim = simularComunicacion({
          id_inmueble: e.inmueble.id,
          barrio: e.inmueble.barrio,
          canal: canalElegido,
          evento: 'agendada',
          fecha,
          franja,
          telefono: telefonoDe(e.inmueble.id),
          canalRespaldo: rec.canalRespaldo,
        })
        const creada = await onAgendar({
          id_inmueble: e.inmueble.id,
          id_hogar: hogarIdDe(e.inmueble.id) ?? null,
          fecha,
          franja,
          canal: canalElegido,
          canal_sugerido: rec.canalOptimo,
          urgencia: rec.urgencia,
          motivo: rec.motivoVisita,
          notas: sim.mensaje.slice(0, 480),
        })
        creadas.push(creada)
      }
      setLoteCitas(creadas)
      if (creadas[0]) abrirChatDeCita(creadas[0], true)
      setSeleccionados([])
    } finally {
      setGuardando(false)
    }
  }

  // Simular respuesta AFIRMATIVA de la familia (natural + bot QVAC si está encendido)
  const simularRespuestaSi = (textoCustom?: string) => {
    if (!chat || chat.escribiendo) return
    limpiarTimers()
    const { cita, barrio } = chat
    const textoFam = textoCustom?.trim() || respuestaFamiliaSi(cita)

    setChat((prev) => (prev ? { ...prev, escribiendo: 'familia' } : prev))

    programar(() => {
      setChat((prev) =>
        prev
          ? {
              ...prev,
              escribiendo: 'bot',
              mensajes: [...prev.mensajes, { id: `fam-${Date.now()}`, de: 'familia', texto: textoFam, hora: horaActual() }],
            }
          : prev,
      )
      programar(async () => {
        const respaldo = respuestaBotConfirmada(barrio, cita.fecha, cita.franja, cita.id_inmueble)
        const textoBot = await responderBotConQvac({
          iaLista,
          contexto: `La familia acaba de confirmar la visita gratuita en ${barrio} (${cita.id_inmueble}) para el ${fechaHumana(cita.fecha)} en ${franjaHumana(cita.franja, true)}. Confirma con calidez y recuerda que les avisarán 2 horas antes.`,
          mensajeFamilia: textoFam,
          respaldo,
        })
        await onActualizarCita(cita.id, { estado: 'confirmada' })
        setChat((prev) =>
          prev && prev.cita.id === cita.id
            ? {
                ...prev,
                cita: { ...prev.cita, estado: 'confirmada' },
                fase: 'confirmada',
                escribiendo: null,
                mensajes: [...prev.mensajes, { id: `bot-ok-${Date.now()}`, de: 'bot', texto: textoBot, hora: horaActual() }],
              }
            : prev,
        )
        setLoteCitas((ls) => ls.map((x) => (x.id === cita.id ? { ...x, estado: 'confirmada' } : x)))
      }, 580)
    }, 520)
  }

  // Simular respuesta NEGATIVA de la familia → el bot propone reagendar con tono natural
  const simularRespuestaNo = (textoCustom?: string, franjaSugerida?: FranjaCita) => {
    if (!chat || chat.escribiendo) return
    limpiarTimers()
    const { cita, barrio, propuestaFecha } = chat
    const nuevaFranja = franjaSugerida ?? chat.propuestaFranja
    const textoFam = textoCustom?.trim() || respuestaFamiliaNo(cita)

    setChat((prev) => (prev ? { ...prev, escribiendo: 'familia', propuestaFranja: nuevaFranja } : prev))

    programar(() => {
      setChat((prev) =>
        prev
          ? {
              ...prev,
              escribiendo: 'bot',
              mensajes: [...prev.mensajes, { id: `fam-no-${Date.now()}`, de: 'familia', texto: textoFam, hora: horaActual() }],
            }
          : prev,
      )
      programar(async () => {
        const respaldo = respuestaBotPropuesta(propuestaFecha, nuevaFranja, cita.id_inmueble)
        const textoBot = await responderBotConQvac({
          iaLista,
          contexto: `La familia en ${barrio} no puede en el horario inicial. Propón con amabilidad mover la visita para el ${fechaHumana(propuestaFecha)} en ${franjaHumana(nuevaFranja, true)} e invítala a confirmar o elegir otra fecha abajo.`,
          mensajeFamilia: textoFam,
          respaldo,
        })
        setChat((prev) =>
          prev && prev.cita.id === cita.id
            ? {
                ...prev,
                fase: 'reagendar',
                escribiendo: null,
                propuestaFranja: nuevaFranja,
                mensajes: [...prev.mensajes, { id: `bot-prop-${Date.now()}`, de: 'bot', texto: textoBot, hora: horaActual() }],
              }
            : prev,
        )
      }, 600)
    }, 520)
  }

  // Confirmar reagendamiento propuesto en el chat
  const confirmarReagendamiento = (textoCustom?: string) => {
    if (!chat || chat.escribiendo) return
    limpiarTimers()
    const { cita, barrio, propuestaFecha, propuestaFranja } = chat
    const textoFam = textoCustom?.trim() || respuestaFamiliaAceptaNueva(propuestaFecha, propuestaFranja, cita.id_inmueble)

    setChat((prev) => (prev ? { ...prev, escribiendo: 'familia' } : prev))

    programar(() => {
      setChat((prev) =>
        prev
          ? {
              ...prev,
              escribiendo: 'bot',
              mensajes: [...prev.mensajes, { id: `fam-rep-${Date.now()}`, de: 'familia', texto: textoFam, hora: horaActual() }],
            }
          : prev,
      )
      programar(async () => {
        const respaldo = respuestaBotReagendada(barrio, propuestaFecha, propuestaFranja, cita.id_inmueble)
        const textoBot = await responderBotConQvac({
          iaLista,
          contexto: `La familia aceptó reagendar la visita en ${barrio} para el ${fechaHumana(propuestaFecha)} en ${franjaHumana(propuestaFranja, true)}. Confirma el cambio brevemente y con amabilidad.`,
          mensajeFamilia: textoFam,
          respaldo,
        })
        await onActualizarCita(cita.id, { estado: 'reprogramada', fecha: propuestaFecha, franja: propuestaFranja })
        setChat((prev) =>
          prev && prev.cita.id === cita.id
            ? {
                ...prev,
                cita: { ...prev.cita, estado: 'reprogramada', fecha: propuestaFecha, franja: propuestaFranja },
                fase: 'reprogramada',
                escribiendo: null,
                mensajes: [...prev.mensajes, { id: `bot-rep-ok-${Date.now()}`, de: 'bot', texto: textoBot, hora: horaActual() }],
              }
            : prev,
        )
        setLoteCitas((ls) =>
          ls.map((x) => (x.id === cita.id ? { ...x, estado: 'reprogramada', fecha: propuestaFecha, franja: propuestaFranja } : x)),
        )
      }, 580)
    }, 480)
  }

  // Simular «No responde» y ofrecer escalamiento al canal de respaldo
  const simularSinRespuesta = async () => {
    if (!chat || chat.escribiendo) return
    limpiarTimers()
    const { cita, respaldo } = chat
    await onActualizarCita(cita.id, { estado: 'no_contactado' })
    setChat((prev) =>
      prev
        ? {
            ...prev,
            cita: { ...prev.cita, estado: 'no_contactado' },
            fase: 'sin_respuesta',
            mensajes: [
              ...prev.mensajes,
              { id: `sys-nr-${Date.now()}`, de: 'sistema', texto: `Sin respuesta por ${cita.canal}. Respaldo sugerido: ${respaldo}.`, hora: horaActual() },
            ],
          }
        : prev,
    )
    setLoteCitas((ls) => ls.map((x) => (x.id === cita.id ? { ...x, estado: 'no_contactado' } : x)))
  }

  const escalarCanal = async () => {
    if (!chat) return
    const nuevoCanal = chat.respaldo
    await onActualizarCita(chat.cita.id, { estado: 'agendada', canal: nuevoCanal })
    const actualizada: Cita = { ...chat.cita, estado: 'agendada', canal: nuevoCanal }
    setLoteCitas((ls) => ls.map((x) => (x.id === actualizada.id ? actualizada : x)))
    abrirChatDeCita(actualizada, true)
  }

  const enviarTextoLibre = (e: React.FormEvent) => {
    e.preventDefault()
    const t = textoLibre.trim()
    if (!t || !chat || chat.escribiendo) return
    setTextoLibre('')
    if (chat.fase === 'reagendar') {
      confirmarReagendamiento(t)
      return
    }
    const { intencion, franjaPreferida } = interpretarMensajeFamilia(t, chat.cita.franja)
    if (intencion === 'reagendar') {
      simularRespuestaNo(t, franjaPreferida)
    } else {
      simularRespuestaSi(t)
    }
  }

  const marcarRealizada = async (c: Cita) => {
    await onActualizarCita(c.id, { estado: 'realizada' })
    setLoteCitas((ls) => ls.map((x) => (x.id === c.id ? { ...x, estado: 'realizada' } : x)))
    if (chat?.cita.id === c.id) {
      setChat((prev) => (prev ? { ...prev, cita: { ...prev.cita, estado: 'realizada' }, fase: 'confirmada' } : prev))
    }
  }

  const filtrosActivos =
    (zonaFiltro ? 1 : 0) + (minScore > 0 || maxScore < 100 ? 1 : 0) + (soloSinCita ? 1 : 0) + (soloSinVisita ? 1 : 0) + (criterio !== 'riesgo' ? 1 : 0)

  return (
    <div className="vista-campo vc-min">
      {/* Barra superior minimalista */}
      <header className="vc-bar card">
        <div className="vc-bar-izq">
          <div className="seg" role="tablist" aria-label="Modo de agendamiento">
            <button role="tab" aria-selected={modo === 'inmueble'} className={modo === 'inmueble' ? 'on' : ''} onClick={() => setModo('inmueble')}>
              Por inmueble
            </button>
            <button role="tab" aria-selected={modo === 'zona'} className={modo === 'zona' ? 'on' : ''} onClick={() => setModo('zona')}>
              Por zona ({resumenZonas.length})
            </button>
          </div>

          {modo === 'inmueble' && (
            <div className="vc-niveles" role="group" aria-label="Filtrar por nivel">
              <button className={`pill ${nivel === '' ? 'on' : ''}`} onClick={() => setNivel('')}>
                Todos
              </button>
              {NIVELES_FILTRO.map((n) => (
                <button key={n} className={`pill ${nivel === n ? 'on' : ''}`} onClick={() => setNivel(nivel === n ? '' : n)}>
                  <i className="punto-nivel" style={{ background: NIVEL_COLOR[n] }} />
                  {NIVEL_LABEL[n]} <small>{conteosNivel[n]}</small>
                </button>
              ))}
              {totalSinVisita > 0 && (
                <button
                  className={`pill ${soloSinVisita ? 'on' : ''}`}
                  onClick={() => setSoloSinVisita((v) => !v)}
                  title="Inmuebles sin fecha de última visita técnica en el sample"
                >
                  Sin visita previa <small>{totalSinVisita}</small>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="vc-bar-der">
          <input
            className="buscar vc-buscar"
            type="search"
            placeholder={modo === 'zona' ? 'Buscar zona…' : 'Buscar ID o barrio…'}
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            aria-label="Buscar"
          />

          {modo === 'inmueble' && (
            <details className="vc-mas-filtros">
              <summary className="btn">
                Filtros {filtrosActivos > 0 && <span className="vc-dot-n">{filtrosActivos}</span>}
              </summary>
              <div className="vc-filtros-pop card">
                <label className="small">
                  Zona
                  <select className="buscar" value={zonaFiltro} onChange={(e) => setZonaFiltro(e.target.value)}>
                    <option value="">Todas las zonas</option>
                    {resumenZonas.map((z) => (
                      <option key={z.zona} value={z.zona}>
                        {z.zona}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="small">
                  Ordenar por
                  <select className="buscar" value={criterio} onChange={(e) => setCriterio(e.target.value as CriterioOrdenCampo)}>
                    {CRITERIOS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="vc-rango">
                  <span className="small muted">Puntaje:</span>
                  <input className="vc-num" type="number" min={0} max={100} value={minScore} onChange={(e) => setMinScore(Math.max(0, Math.min(100, +e.target.value || 0)))} />
                  <span className="small muted">–</span>
                  <input className="vc-num" type="number" min={0} max={100} value={maxScore} onChange={(e) => setMaxScore(Math.max(0, Math.min(100, +e.target.value || 100)))} />
                </div>
                <label className="small vc-check">
                  <input type="checkbox" checked={soloSinCita} onChange={(e) => setSoloSinCita(e.target.checked)} />
                  Solo sin cita agendada
                </label>
                <label className="small vc-check">
                  <input type="checkbox" checked={soloSinVisita} onChange={(e) => setSoloSinVisita(e.target.checked)} />
                  Solo sin visita técnica previa
                </label>
              </div>
            </details>
          )}

          <span className="small muted vc-sesion-tag" title={sesionEmail ? `Sesión activa: ${sesionEmail}` : 'Modo demo local'}>
            {sesionEmail ? '● Conectado' : '○ Demo'}
          </span>
        </div>
      </header>

      {/* Cuerpo limpio en 2 columnas */}
      <div className="vc-grid vc-grid-min">
        {/* Columna izquierda: Lista de inmuebles O tarjetas de zonas */}
        <section className="vc-lista card">
          {modo === 'inmueble' ? (
            <>
              <div className="row between wrap gap vc-lista-head">
                <span className="small muted">
                  <b>{filtrados.length}</b> inmuebles
                  {zonaFiltro && (
                    <>
                      {' '}
                      en <b>{nombreZonaLimpio(zonaFiltro)}</b>{' '}
                      <button className="vc-link-x" onClick={() => setZonaFiltro('')}>
                        ×
                      </button>
                    </>
                  )}
                  {seleccionados.length > 0 && ` · ${seleccionados.length} seleccionados`}
                </span>
                <div className="row gap">
                  <button className="btn" onClick={() => (setSeleccionados(filtrados.slice(0, 5).map((e) => e.inmueble.id)), setPanelDer('agendar'))} disabled={!filtrados.length}>
                    Top 5
                  </button>
                  {seleccionados.length > 0 && (
                    <button className="btn" onClick={() => setSeleccionados([])}>
                      Limpiar
                    </button>
                  )}
                </div>
              </div>

              <div className="vc-tabla-wrap">
                <table className="vc-tabla vc-tabla-min">
                  <thead>
                    <tr>
                      <th style={{ width: 28 }}></th>
                      <th>Inmueble</th>
                      <th>Riesgo</th>
                      <th>Canal / Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtrados.slice(0, limite).map((e) => {
                      const i = e.inmueble
                      const rec = recomendarAgendamiento(e)
                      const cita = citasPorInm.get(i.id)
                      const marcado = selSet.has(i.id)
                      return (
                        <tr key={i.id} className={marcado ? 'sel' : ''} onClick={() => toggleSel(i.id)}>
                          <td onClick={(ev) => ev.stopPropagation()}>
                            <input type="checkbox" checked={marcado} onChange={() => toggleSel(i.id)} aria-label={`Seleccionar ${i.id}`} />
                          </td>
                          <td>
                            <div className="vc-inm-tit">
                              <b>{i.id}</b>
                              <span>{i.barrio}</span>
                            </div>
                            <div className="small muted">
                              {AMENAZA_LABEL[i.amenaza_tipo]} · {i.personas} pers. · Estrato {i.estrato}
                              {i.reto && (
                                <>
                                  {' · '}
                                  {i.reto.ultima_visita ? (
                                    <span>Visitado {i.reto.ultima_visita}</span>
                                  ) : (
                                    <span className="vc-sin-visita">Sin visita previa</span>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                          <td>
                            <span className="chip" style={{ background: NIVEL_COLOR[e.riesgo.nivel] }}>
                              {fmt1(e.riesgo.score)}
                            </span>
                          </td>
                          <td>
                            <div className="vc-celda-fin">
                              {cita ? (
                                <button
                                  className="tag ok vc-tag-btn"
                                  onClick={(ev) => {
                                    ev.stopPropagation()
                                    setLoteCitas([])
                                    abrirChatDeCita(cita, false)
                                  }}
                                  title="Abrir chat de esta cita"
                                >
                                  {CANAL_ICONO[cita.canal]} {ESTADO_LABEL[cita.estado]}
                                </button>
                              ) : (
                                <span className="small muted">
                                  {CANAL_ICONO[rec.canalOptimo]} {CANAL_CORTO[rec.canalOptimo]}
                                </span>
                              )}
                              <button
                                className="vc-ico-btn"
                                onClick={(ev) => {
                                  ev.stopPropagation()
                                  onVerEnMapa(claveZona(i), i.id)
                                }}
                                title="Ver en el mapa"
                                aria-label={`Ver ${i.id} en el mapa`}
                              >
                                📍
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {!filtrados.length && (
                      <tr>
                        <td colSpan={4} className="small muted" style={{ textAlign: 'center', padding: 24 }}>
                          No hay inmuebles con estos filtros.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {filtrados.length > limite && (
                <button className="btn" onClick={() => setLimite((l) => l + 50)}>
                  Ver más ({filtrados.length - limite})
                </button>
              )}
            </>
          ) : (
            <>
              <div className="row between wrap gap vc-lista-head">
                <span className="small muted">
                  Selecciona una zona para agendar visitas en bloque ({zonasFiltradas.length} zonas)
                </span>
              </div>
              <div className="vc-zona-grid">
                {zonasFiltradas.map((z) => {
                  const activa = zonaElegida?.zona === z.zona
                  return (
                    <article
                      key={z.zona}
                      className={`vc-zona-card ${activa ? 'on' : ''}`}
                      onClick={() => (setZonaActiva(z.zona), setPanelDer('agendar'))}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault()
                          setZonaActiva(z.zona)
                          setPanelDer('agendar')
                        }
                      }}
                    >
                      <div className="row between gap">
                        <span className="vc-z-cod">{codigoZona(z.zona) || 'ZONA'}</span>
                        <span className="small muted">
                          {CANAL_ICONO[z.canalDom]} {CANAL_CORTO[z.canalDom]}
                        </span>
                      </div>
                      <b className="vc-z-nom">{nombreZonaLimpio(z.zona)}</b>
                      <div className="small muted">{z.amenaza}</div>
                      <div className="vc-z-stats">
                        {z.criticos > 0 && <span className="vc-st-crit">{z.criticos} críticos</span>}
                        {z.sinVisita > 0 && <span className="vc-sin-visita">{z.sinVisita} sin visita</span>}
                        <span>{z.sinCita} sin cita</span>
                      </div>
                      <div className="vc-z-foot">
                        <button
                          className="vc-z-ver"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            setZonaFiltro(z.zona)
                            setModo('inmueble')
                          }}
                        >
                          Ver inmuebles →
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </section>

        {/* Columna derecha: Agendar + Chat interactivo | Citas */}
        <aside className="vc-der card">
          <div className="seg campo-sub" role="tablist">
            <button role="tab" aria-selected={panelDer === 'agendar'} className={panelDer === 'agendar' ? 'on' : ''} onClick={() => setPanelDer('agendar')}>
              Agendar {modo === 'zona' && zonaElegida ? `(${objetivoActual.length})` : selEvaluados.length > 1 ? `(${selEvaluados.length})` : ''}
            </button>
            <button role="tab" aria-selected={panelDer === 'citas'} className={panelDer === 'citas' ? 'on' : ''} onClick={() => setPanelDer('citas')}>
              Citas ({citas.length})
            </button>
          </div>

          {panelDer === 'agendar' && (
            <div className="vc-der-body">
              {/* Tarjeta compacta de agendamiento */}
              {foco && recFoco && (
                <div className="vc-form-min">
                  <div className="vc-objetivo">
                    {modo === 'zona' && zonaElegida ? (
                      <>
                        <div className="row between gap">
                          <b>{nombreZonaLimpio(zonaElegida.zona)}</b>
                          <span className="tag ok">{objetivoActual.length} visitas</span>
                        </div>
                        <div className="vc-alcance" role="group" aria-label="Alcance de la zona">
                          <button className={`pill ${alcanceZona === 'criticos' ? 'on' : ''}`} onClick={() => setAlcanceZona('criticos')}>
                            Críticos ({zonaElegida.criticos})
                          </button>
                          <button className={`pill ${alcanceZona === 'prioritarios' ? 'on' : ''}`} onClick={() => setAlcanceZona('prioritarios')}>
                            Crít. + Altos ({zonaElegida.criticos + zonaElegida.altos})
                          </button>
                          {zonaElegida.sinVisita > 0 && (
                            <button className={`pill ${alcanceZona === 'sin_visita' ? 'on' : ''}`} onClick={() => setAlcanceZona('sin_visita')}>
                              Sin visita ({zonaElegida.sinVisita})
                            </button>
                          )}
                          <button className={`pill ${alcanceZona === 'pendientes' ? 'on' : ''}`} onClick={() => setAlcanceZona('pendientes')}>
                            Pendientes ({zonaElegida.sinCita})
                          </button>
                        </div>
                      </>
                    ) : objetivoActual.length > 1 ? (
                      <>
                        <div className="row between gap">
                          <b>{objetivoActual.length} inmuebles seleccionados</b>
                          <button className="vc-link-x" onClick={() => setSeleccionados([])}>
                            Limpiar
                          </button>
                        </div>
                        <div className="small muted">
                          {objetivoActual
                            .slice(0, 4)
                            .map((x) => x.inmueble.id)
                            .join(', ')}
                          {objetivoActual.length > 4 ? ` +${objetivoActual.length - 4}` : ''}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="row between gap">
                          <div>
                            <b>{foco.inmueble.id}</b> · {foco.inmueble.barrio}
                          </div>
                          <span className="chip" style={{ background: NIVEL_COLOR[foco.riesgo.nivel] }}>
                            {fmt1(foco.riesgo.score)} · {NIVEL_LABEL[foco.riesgo.nivel]}
                          </span>
                        </div>
                        <div className="small muted vc-tel-linea">
                          <span>📱 {telefonoDe(foco.inmueble.id)}</span>
                          <span>·</span>
                          <span>
                            Sugerido: <b>{recFoco.canalOptimo}</b>
                          </span>
                          {foco.inmueble.reto && (
                            <>
                              <span>·</span>
                              {foco.inmueble.reto.ultima_visita ? (
                                <span>Últ. visita: <b>{foco.inmueble.reto.ultima_visita}</b></span>
                              ) : (
                                <span className="vc-sin-visita">Nunca visitado</span>
                              )}
                            </>
                          )}
                        </div>
                        {!recFoco.autorizadoDigital && (
                          <div className="small aviso-dato">Sin autorización digital (Ley 1581): solo visita presencial.</div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Fecha + Franja en una sola fila limpia */}
                  <div className="vc-fila-2">
                    <label className="small">
                      Fecha
                      <input className="buscar" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
                    </label>
                    <div className="vc-franja-wrap">
                      <span className="small muted">Horario</span>
                      <div className="seg" role="group" aria-label="Franja horaria">
                        <button type="button" className={franja === 'manana' ? 'on' : ''} onClick={() => setFranja('manana')}>
                          Mañana
                        </button>
                        <button type="button" className={franja === 'tarde' ? 'on' : ''} onClick={() => setFranja('tarde')}>
                          Tarde
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Selector visual de medio */}
                  <div className="vc-medios" role="group" aria-label="Medio de contacto">
                    <button type="button" className={`pill ${metodo === 'agente' ? 'on' : ''}`} onClick={() => setMetodo('agente')}>
                      ✨ Óptimo
                    </button>
                    {CANALES_CONTACTO.map((c) => {
                      const bloqueado = objetivoActual.length === 1 && !recFoco.autorizadoDigital && c !== 'Visita presencial'
                      return (
                        <button
                          key={c}
                          type="button"
                          disabled={bloqueado}
                          className={`pill ${metodo === c ? 'on' : ''}`}
                          onClick={() => setMetodo(c)}
                          title={bloqueado ? 'Sin autorización digital (Ley 1581)' : c}
                        >
                          {CANAL_ICONO[c]} {CANAL_CORTO[c]}
                        </button>
                      )
                    })}
                  </div>

                  <button className="run" disabled={guardando || !fecha || !objetivoActual.length} onClick={agendarObjetivo}>
                    {guardando
                      ? 'Agendando…'
                      : objetivoActual.length > 1
                        ? `Agendar ${objetivoActual.length} citas y simular envío`
                        : `Agendar y enviar por ${metodo === 'agente' ? recFoco.canalOptimo : metodo}`}
                  </button>
                </div>
              )}

              {/* Selector rápido si se agendó una zona o varios inmuebles */}
              {loteCitas.length > 1 && (
                <div className="vc-lote-bar">
                  <span className="small muted">Enviado a {loteCitas.length} hogares · Probar chat:</span>
                  <div className="vc-lote-chips">
                    {loteCitas.slice(0, 8).map((c) => (
                      <button
                        key={c.id}
                        className={`pill ${chat?.cita.id === c.id ? 'on' : ''}`}
                        onClick={() => abrirChatDeCita(c, false)}
                      >
                        {c.id_inmueble}
                        {c.estado === 'confirmada' ? ' ✓' : c.estado === 'reprogramada' ? ' ↻' : ''}
                      </button>
                    ))}
                    {loteCitas.length > 8 && <span className="small muted">+{loteCitas.length - 8}</span>}
                  </div>
                </div>
              )}

              {/* Simulador de chat interactivo (WhatsApp / SMS / Llamada / Presencial) */}
              {chat ? (
                <section className={`chat-sim ${CANAL_CLASE[chat.cita.canal]}`} aria-label="Simulación de mensajería">
                  <div className={`chat-head ${CANAL_CLASE[chat.cita.canal]}`}>
                    <div className="chat-avatar" aria-hidden="true">
                      {CANAL_ICONO[chat.cita.canal]}
                    </div>
                    <div className="chat-contacto">
                      <b>
                        {chat.cita.id_inmueble} · {chat.barrio}
                      </b>
                      <span>
                        {chat.cita.canal === 'Visita presencial' ? 'Visita en puerta' : chat.telefono}
                        {chat.hogarId ? ` (${chat.hogarId})` : ''} ·{' '}
                        {chat.escribiendo === 'bot'
                          ? 'Bot escribiendo…'
                          : chat.escribiendo === 'familia'
                            ? 'escribiendo…'
                            : chat.cita.canal === 'WhatsApp'
                              ? 'en línea'
                              : chat.cita.canal}
                      </span>
                    </div>
                    <div className="chat-head-tags">
                      {iaLista && <span className="chat-ia-tag" title="Bot redactando con IA local QVAC">✦ QVAC</span>}
                      <span className={`chat-estado-pill ${chat.cita.estado}`}>{ESTADO_LABEL[chat.cita.estado]}</span>
                    </div>
                  </div>

                  <div className="chat-body">
                    <div className="chat-fecha-chip">
                      {chat.cita.canal} · {fechaHumana(chat.cita.fecha)} ({chat.cita.franja === 'manana' ? 'Mañana' : 'Tarde'})
                    </div>

                    {chat.mensajes.map((m) => (
                      <div key={m.id} className={`chat-msg ${m.de}`}>
                        <p>{m.texto}</p>
                        <span className="chat-hora">
                          {m.hora}
                          {m.de === 'bot' && chat.cita.canal === 'WhatsApp' && <i className="chat-check"> ✓✓</i>}
                        </span>
                      </div>
                    ))}

                    {chat.escribiendo && (
                      <div className={`chat-msg ${chat.escribiendo} chat-typing`}>
                        <span className="chat-dots" aria-label="Escribiendo">
                          <i />
                          <i />
                          <i />
                        </span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Controles interactivos para simular la respuesta de la familia */}
                  <div className="chat-foot">
                    {chat.fase === 'esperando' && !chat.escribiendo && (
                      <>
                        <div className="chat-sim-lbl">Simular respuesta del hogar:</div>
                        <div className="chat-acciones">
                          <button className="chat-btn ok" onClick={() => simularRespuestaSi()}>
                            ✓ Sí, confirmo
                          </button>
                          <button className="chat-btn warn" onClick={() => simularRespuestaNo()}>
                            ✕ No puedo (reagendar)
                          </button>
                          <button className="chat-btn muted-btn" onClick={simularSinRespuesta}>
                            📵 No responde
                          </button>
                        </div>
                        <form className="chat-input-row" onSubmit={enviarTextoLibre}>
                          <input
                            type="text"
                            placeholder="O escribe como la familia («Sí», «No puedo»)…"
                            value={textoLibre}
                            onChange={(e) => setTextoLibre(e.target.value)}
                          />
                          <button type="submit" disabled={!textoLibre.trim()}>
                            Enviar
                          </button>
                        </form>
                      </>
                    )}

                    {chat.fase === 'reagendar' && !chat.escribiendo && (
                      <div className="chat-reagendar">
                        <div className="chat-sim-lbl">Nueva fecha propuesta para reagendar:</div>
                        <div className="chat-reag-row">
                          <input
                            type="date"
                            value={chat.propuestaFecha}
                            onChange={(e) => setChat((prev) => (prev ? { ...prev, propuestaFecha: e.target.value } : prev))}
                          />
                          <select
                            value={chat.propuestaFranja}
                            onChange={(e) =>
                              setChat((prev) => (prev ? { ...prev, propuestaFranja: e.target.value as FranjaCita } : prev))
                            }
                          >
                            <option value="manana">Mañana</option>
                            <option value="tarde">Tarde</option>
                          </select>
                          <button className="chat-btn ok" onClick={() => confirmarReagendamiento()}>
                            ✓ Confirmar nueva cita
                          </button>
                        </div>
                      </div>
                    )}

                    {chat.fase === 'sin_respuesta' && (
                      <div className="chat-acciones">
                        <button className="chat-btn ok" onClick={escalarCanal}>
                          {CANAL_ICONO[chat.respaldo]} Escalar a {chat.respaldo}
                        </button>
                      </div>
                    )}

                    {(chat.fase === 'confirmada' || chat.fase === 'reprogramada') && (
                      <div className="chat-listo">
                        <span>
                          Cita {chat.cita.estado === 'realizada' ? 'realizada' : chat.fase} para el <b>{chat.cita.fecha}</b> (
                          {chat.cita.franja === 'manana' ? 'Mañana' : 'Tarde'})
                        </span>
                        {chat.cita.estado !== 'realizada' && (
                          <button className="pill on" onClick={() => marcarRealizada(chat.cita)}>
                            ✓ Marcar realizada
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </section>
              ) : (
                <div className="chat-vacio">
                  <span>💬</span>
                  <p className="small muted">
                    Agenda un inmueble o una zona para ver aquí la simulación en vivo del chat con el número del hogar.
                  </p>
                </div>
              )}
            </div>
          )}

          {panelDer === 'citas' && (
            <ul className="campo-lista vc-scroll">
              {citas.map((c) => {
                const ev = porId.get(c.id_inmueble)
                return (
                  <li key={c.id} className="campo-card vc-cita-item">
                    <div className="row between gap">
                      <div>
                        <b>
                          {c.id_inmueble} {ev ? `· ${ev.inmueble.barrio}` : ''}
                        </b>
                        <div className="small muted">
                          {c.fecha} · {c.franja === 'manana' ? 'Mañana' : 'Tarde'} · {CANAL_ICONO[c.canal]} {CANAL_CORTO[c.canal]}
                        </div>
                      </div>
                      <span className={`chat-estado-pill ${c.estado}`}>{ESTADO_LABEL[c.estado]}</span>
                    </div>
                    <div className="row gap wrap">
                      <button
                        className="pill"
                        onClick={() => {
                          setLoteCitas([])
                          abrirChatDeCita(c, false)
                        }}
                      >
                        💬 Abrir chat
                      </button>
                      {c.estado !== 'realizada' && (
                        <button className="pill on" onClick={() => marcarRealizada(c)}>
                          ✓ Realizada
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
              {!citas.length && <li className="small muted vc-vacio-li">Aún no hay citas agendadas.</li>}
            </ul>
          )}
        </aside>
      </div>
    </div>
  )
}
