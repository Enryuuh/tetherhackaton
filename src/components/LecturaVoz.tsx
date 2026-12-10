import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { explicacionParaGuia, extraerSegmentosVisible, humanizarParaLocutor, lecturaVoz, presentacionLocutor, vozSoportada, type ObjetivoGuia, type SegmentoVoz } from '../accesibilidad/voz'

const CLAVE_GUIA = 'pq-guia-voz'

/** Traduce el elemento bajo el cursor (o con el foco) a una explicación hablada breve. */
function fraseGuiaDe(el: EventTarget | null): string {
  if (!(el instanceof Element)) return ''
  const objetivo = el.closest('button, a[href], input, select, textarea, summary, [role="button"], [role="tab"], [tabindex="0"], [data-guia]') as HTMLElement | null
  if (!objetivo) return ''
  const rolAttr = objetivo.getAttribute('role')
  const tipo = (objetivo.getAttribute('type') ?? '').toLowerCase()
  let rol: ObjetivoGuia['rol'] = 'otro'
  if (objetivo.tagName === 'A') rol = 'enlace'
  else if (objetivo.tagName === 'TEXTAREA' || (objetivo.tagName === 'INPUT' && !['checkbox', 'radio', 'range'].includes(tipo))) rol = 'caja'
  else if (objetivo.tagName === 'SELECT') rol = 'lista'
  else if (tipo === 'checkbox' || tipo === 'radio' || rolAttr === 'switch' || rolAttr === 'checkbox') rol = 'interruptor'
  else if (objetivo.tagName === 'BUTTON' || rolAttr === 'button' || rolAttr === 'tab') rol = 'boton'
  else if (objetivo.hasAttribute('data-guia')) rol = 'tarjeta'
  const entrada = objetivo as HTMLInputElement
  const texto =
    objetivo.getAttribute('aria-label') ||
    (objetivo.innerText || objetivo.textContent || '').trim() ||
    entrada.placeholder ||
    entrada.value ||
    ''
  const titulo = objetivo.getAttribute('title') || ''
  const ayuda = objetivo.dataset.guia || (titulo && titulo !== texto ? titulo.replace(/\.+$/, '') : undefined)
  return explicacionParaGuia({ rol, texto: humanizarParaLocutor(texto).slice(0, 160), ayuda })
}

const VELOCIDADES = [
  { valor: 0.85, etiqueta: 'Lenta' },
  { valor: 1, etiqueta: 'Normal' },
  { valor: 1.2, etiqueta: 'Rápida' },
]

function useEstadoLectura() {
  return useSyncExternalStore(
    (cb) => lecturaVoz.suscribir(cb),
    () => lecturaVoz.estado,
    () => 'reposo' as const,
  )
}

/**
 * Botón de escucha con texto propio (p. ej. la ficha del barrio en la consulta ciudadana).
 * Botones grandes (mín. 48 px), con etiqueta para lector de pantalla y estado anunciado.
 */
export function BotonEscuchar({
  texto,
  etiqueta = 'Escuchar',
  className = '',
}: {
  /** Texto exacto a leer (plano o por segmentos con prosodia), o función que lo arma al pulsar. */
  texto: string | SegmentoVoz[] | (() => string | SegmentoVoz[])
  etiqueta?: string
  className?: string
}) {
  const estado = useEstadoLectura()
  const [vel, setVel] = useState(lecturaVoz.velocidad)
  const leyendo = estado !== 'reposo'
  const soporta = vozSoportada()

  const alEscuchar = () => {
    if (leyendo) return lecturaVoz.detener()
    const t = typeof texto === 'function' ? texto() : texto
    if (Array.isArray(t)) lecturaVoz.leerSegmentos(t, vel)
    else if (t) lecturaVoz.leer(t, vel)
  }

  return (
    <span className={`lectura-inline ${className}`}>
      <button
        type="button"
        className="btn-escuchar"
        onClick={alEscuchar}
        disabled={!soporta}
        aria-pressed={leyendo}
        data-guia="Escuchar. Si lo pulsas, te leo este contenido en voz alta, como un locutor."
        title={soporta ? undefined : 'Este navegador no tiene lectura por voz. Prueba Chrome o Edge.'}
      >
        {leyendo ? '⏹ Detener lectura' : `🔊 ${etiqueta}`}
      </button>
      {leyendo && (
        <>
          <button type="button" className="btn-escuchar-sec" onClick={() => lecturaVoz.alternarPausa()} aria-label={estado === 'pausado' ? 'Seguir leyendo' : 'Pausar lectura'}>
            {estado === 'pausado' ? '▶ Seguir' : '⏸ Pausar'}
          </button>
          <label className="lectura-vel">
            Velocidad{' '}
            <select
              aria-label="Velocidad de lectura"
              value={vel}
              onChange={(e) => {
                const v = Number(e.target.value)
                setVel(v)
                lecturaVoz.fijarVelocidad(v)
              }}
            >
              {VELOCIDADES.map((v) => (
                <option key={v.valor} value={v.valor}>
                  {v.etiqueta}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {estado === 'leyendo' ? 'Leyendo en voz alta.' : estado === 'pausado' ? 'Lectura en pausa.' : ''}
      </span>
    </span>
  )
}

/**
 * Botón flotante inferior izquierdo: «Escuchar todo» lee la página como un locutor,
 * y «Guía del cursor» explica en voz alta cada elemento al pasar el cursor o el foco sobre él.
 * Solo se monta en la consulta ciudadana (App: rama SOLO_CONSULTA), no en la herramienta de funcionarios.
 */
export function LecturaGlobal() {
  const estado = useEstadoLectura()
  const [vel, setVel] = useState(lecturaVoz.velocidad)
  const [guiaOn, setGuiaOn] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_GUIA) === '1'
    } catch {
      return false
    }
  })
  const leyendo = estado !== 'reposo'
  const soporta = vozSoportada()

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_GUIA, guiaOn ? '1' : '0')
    } catch {
      // ignorar
    }
  }, [guiaOn])

  // Guía del cursor: al posar el cursor (o el foco) ~650 ms sobre un control, se explica en voz alta.
  useEffect(() => {
    if (!guiaOn || !soporta) return
    let temporizador: ReturnType<typeof setTimeout> | undefined
    let ultimoEl: Element | null = null
    let ultimaFrase = ''
    let ultimoMomento = 0
    const programar = (e: Event) => {
      if (!(e.target instanceof Element)) return
      const objetivo = e.target.closest('button, a[href], input, select, textarea, summary, [role="button"], [role="tab"], [tabindex="0"], [data-guia]')
      if (!objetivo || objetivo === ultimoEl) return
      ultimoEl = objetivo
      if (temporizador) clearTimeout(temporizador)
      temporizador = setTimeout(() => {
        if (document.hidden) return
        const frase = fraseGuiaDe(objetivo)
        const ahora = Date.now()
        if (!frase || (frase === ultimaFrase && ahora - ultimoMomento < 5000)) return
        ultimaFrase = frase
        ultimoMomento = ahora
        lecturaVoz.guia(frase)
      }, 650)
    }
    document.addEventListener('mouseover', programar)
    document.addEventListener('focusin', programar)
    return () => {
      document.removeEventListener('mouseover', programar)
      document.removeEventListener('focusin', programar)
      if (temporizador) clearTimeout(temporizador)
      // Al apagar la guía se calla solo lo que ella estaba diciendo (sin tocar una lectura en curso).
      if (lecturaVoz.estado === 'reposo' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [guiaOn, soporta])

  return (
    <div className="lectura-flotante" data-no-lectura>
      <button
        type="button"
        className="btn-escuchar lectura-flotante-btn"
        onClick={() =>
          leyendo
            ? lecturaVoz.detener()
            : lecturaVoz.leerSegmentos(
                [
                  { tipo: 'titulo', texto: 'Previene Quilla' },
                  { tipo: 'parrafo', texto: presentacionLocutor(window.location.pathname + window.location.search) },
                  ...extraerSegmentosVisible(),
                ],
                vel,
              )
        }
        disabled={!soporta}
        aria-pressed={leyendo}
        data-guia="Escuchar todo. Si lo pulsas, te leo toda la pantalla en voz alta, como un locutor, sin símbolos ni cifras raras."
        title={soporta ? 'Escuchar en voz alta todo el texto visible de esta pantalla' : 'Este navegador no tiene lectura por voz. Prueba Chrome o Edge.'}
      >
        {leyendo ? '⏹ Detener' : '🔊 Escuchar todo'}
      </button>
      <button
        type="button"
        className="btn-escuchar-sec lectura-flotante-btn"
        onClick={() => setGuiaOn((v) => !v)}
        disabled={!soporta}
        aria-pressed={guiaOn}
        data-guia="Guía del cursor. Si la activas, a medida que pases el cursor sobre botones, casillas y tarjetas, te explico en voz alta qué es cada cosa y qué pasa si lo pulsas."
      >
        🧭 Guía del cursor: {guiaOn ? 'Activada' : 'Desactivada'}
      </button>
      {guiaOn && (
        <span className="lectura-controles small">
          Pasa el cursor sobre botones, tarjetas y casillas, o muévete con la tecla Tab, y te explico qué es cada cosa.
        </span>
      )}
      {leyendo && (
        <span className="lectura-controles">
          <button type="button" className="btn-escuchar-sec" onClick={() => lecturaVoz.alternarPausa()} aria-label={estado === 'pausado' ? 'Seguir leyendo' : 'Pausar lectura'}>
            {estado === 'pausado' ? '▶ Seguir' : '⏸ Pausar'}
          </button>
          <label className="lectura-vel">
            Velocidad{' '}
            <select
              aria-label="Velocidad de lectura"
              value={vel}
              onChange={(e) => {
                const v = Number(e.target.value)
                setVel(v)
                lecturaVoz.fijarVelocidad(v)
              }}
            >
              {VELOCIDADES.map((v) => (
                <option key={v.valor} value={v.valor}>
                  {v.etiqueta}
                </option>
              ))}
            </select>
          </label>
        </span>
      )}
      {!soporta && <span className="small muted">Sin voz en este navegador</span>}
      <span className="sr-only" role="status" aria-live="polite">
        {estado === 'leyendo' ? 'Leyendo en voz alta.' : estado === 'pausado' ? 'Lectura en pausa.' : ''}
      </span>
    </div>
  )
}

/* ------------------------------------------------ dictado por voz (voz → texto) */

/** Botón de micrófono para dictar la búsqueda (Web Speech `SpeechRecognition`, es-CO). Si el navegador no lo soporta, no se muestra. */
export function BotonDictar({ onTexto }: { onTexto: (texto: string) => void }) {
  const [escuchando, setEscuchando] = useState(false)
  const recRef = useRef<unknown>(null)

  useEffect(() => () => {
    const r = recRef.current as { abort?: () => void } | null
    r?.abort?.()
  }, [])

  if (typeof window === 'undefined') return null
  const Rec = (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
  if (!Rec) return null

  const alDictar = () => {
    if (escuchando) {
      ;(recRef.current as { stop?: () => void })?.stop?.()
      setEscuchando(false)
      return
    }
    const rec = new (Rec as new () => {
      lang: string
      interimResults: boolean
      maxAlternatives: number
      continuous: boolean
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
      onend: (() => void) | null
      onerror: (() => void) | null
      start: () => void
      stop: () => void
    })()
    rec.lang = 'es-CO'
    rec.interimResults = false
    rec.maxAlternatives = 1
    rec.continuous = false
    rec.onresult = (e) => {
      const t = e.results[0]?.[0]?.transcript?.trim()
      if (t) onTexto(t)
    }
    rec.onend = () => setEscuchando(false)
    rec.onerror = () => setEscuchando(false)
    recRef.current = rec
    setEscuchando(true)
    try {
      rec.start()
    } catch {
      setEscuchando(false)
    }
  }

  return (
    <button
      type="button"
      className={`btn-dictar ${escuchando ? 'activo' : ''}`}
      onClick={alDictar}
      aria-pressed={escuchando}
      aria-label={escuchando ? 'Detener dictado por voz' : 'Dictar la búsqueda con tu voz'}
      title={escuchando ? 'Escuchando… toca para detener' : 'Dictar con tu voz'}
    >
      🎙
    </button>
  )
}
