import { useEffect, useRef, useState } from 'react'
import { chat, estadoQvac, QVAC_MODELO, QVAC_URL, type Mensaje } from '../ia/qvac'
import { ejecutarHerramienta, HERRAMIENTAS, SISTEMA, type ContextoAsistente } from '../ia/herramientas'

interface Burbuja {
  quien: 'yo' | 'ia' | 'herramienta' | 'error'
  texto: string
}

const SUGERENCIAS = [
  '¿Qué zonas atiendo primero y por qué?',
  '¿Qué pasa si el presupuesto sube al 50 %?',
  'Explícame la zona ZI-01',
  '¿Cómo cambia el riesgo en 2050 con el clima?',
  'Envía las alertas de temporada de este mes a todas las zonas',
  '¿Qué recomiendo en octubre, el mes más lluvioso?',
]

const NOMBRE_HERRAMIENTA: Record<string, string> = {
  resumen_plan: 'Resumen del plan',
  ranking_zonas: 'Ranking de zonas',
  detalle_zona: 'Ficha de zona',
  simular_presupuesto: 'Simulación de presupuesto',
  alertas_lluvia: 'Alertas de lluvia',
  proyeccion_clima: 'Proyección climática',
  alertas_temporada: 'Alertas de temporada',
}

/** Asistente con IA local (QVAC): conversa sobre el plan usando el modelo de la app como herramienta. */
export default function Asistente({ contexto }: { contexto: ContextoAsistente }) {
  const [abierto, setAbierto] = useState(false)
  const [estado, setEstado] = useState<'revisando' | 'listo' | 'apagado'>('revisando')
  const [burbujas, setBurbujas] = useState<Burbuja[]>([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [velocidad, setVelocidad] = useState('')
  /** Texto que el modelo está escribiendo ahora mismo (streaming) */
  const [enVivo, setEnVivo] = useState('')
  const historial = useRef<Mensaje[]>([{ role: 'system', content: SISTEMA }])
  const ctx = useRef(contexto)
  const fin = useRef<HTMLDivElement>(null)
  ctx.current = contexto

  useEffect(() => {
    if (!abierto) return
    let vivo = true
    estadoQvac().then((e) => vivo && setEstado(e.ok ? 'listo' : 'apagado'))
    return () => {
      vivo = false
    }
  }, [abierto])
  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' })
  }, [burbujas, pensando, enVivo])

  async function preguntar(pregunta: string) {
    const q = pregunta.trim()
    if (!q || pensando) return
    setTexto('')
    setBurbujas((b) => [...b, { quien: 'yo', texto: q }])
    historial.current.push({ role: 'user', content: q })
    setPensando(true)
    try {
      let tokens = 0
      let ms = 0
      // Hasta 4 vueltas: la IA pide herramientas, la app las ejecuta con su modelo y le devuelve los datos
      for (let vuelta = 0; vuelta < 4; vuelta++) {
        const { mensaje, stats } = await chat(historial.current, HERRAMIENTAS, setEnVivo)
        setEnVivo('')
        tokens += stats.tokens
        ms += stats.ms
        historial.current.push(mensaje)
        if (!mensaje.tool_calls) {
          setBurbujas((b) => [...b, { quien: 'ia', texto: mensaje.content || '(sin respuesta)' }])
          break
        }
        for (const ll of mensaje.tool_calls) {
          const res = ejecutarHerramienta(ll.function.name, ll.function.arguments, ctx.current)
          setBurbujas((b) => [...b, { quien: 'herramienta', texto: NOMBRE_HERRAMIENTA[ll.function.name] ?? ll.function.name }])
          historial.current.push({ role: 'tool', tool_call_id: ll.id, content: JSON.stringify(res) })
        }
      }
      if (tokens && ms) setVelocidad(`${tokens} tokens · ${(ms / 1000).toFixed(1)} s`)
      setEstado('listo')
    } catch (e) {
      setEstado('apagado')
      setBurbujas((b) => [...b, { quien: 'error', texto: e instanceof Error ? e.message : 'No se pudo hablar con QVAC' }])
    } finally {
      setEnVivo('')
      setPensando(false)
    }
  }

  function reiniciar() {
    historial.current = [{ role: 'system', content: SISTEMA }]
    setBurbujas([])
    setVelocidad('')
  }

  return (
    <>
      <button className="asis-fab" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} aria-controls="asistente-panel">
        <span aria-hidden="true">✦</span> Asistente IA local
      </button>
      {abierto && (
        <section id="asistente-panel" className="asis-panel" aria-label="Asistente con IA local">
          <header className="asis-cab">
            <div>
              <strong>Asistente del plan</strong>
              <div className={`asis-estado ${estado}`}>
                <span className="punto" aria-hidden="true" />
                {estado === 'listo' && `QVAC · ${QVAC_MODELO} · en este equipo, sin nube`}
                {estado === 'revisando' && 'Buscando el servidor QVAC…'}
                {estado === 'apagado' && 'QVAC apagado'}
              </div>
            </div>
            <div className="asis-acciones">
              {burbujas.length > 0 && (
                <button onClick={reiniciar} title="Nueva conversación">
                  Nueva
                </button>
              )}
              <button onClick={() => setAbierto(false)} aria-label="Cerrar asistente">
                ✕
              </button>
            </div>
          </header>

          <div className="asis-chat" aria-live="polite">
            {estado === 'apagado' && (
              <div className="asis-aviso">
                Enciende la IA local en este equipo: <code>npm run ia</code> (servidor QVAC en <code>{QVAC_URL}</code>). Si la IA corre en otro equipo,
                conéctate por P2P con <code>npm run ia:conectar -- &lt;llave&gt;</code>.
              </div>
            )}
            {burbujas.length === 0 && estado !== 'apagado' && (
              <div className="asis-vacio">
                <p>Pregúntame por el plan. Las cifras salen del modelo de la app; yo las explico. Nada sale de este equipo.</p>
                <div className="asis-sugerencias">
                  {SUGERENCIAS.map((s) => (
                    <button key={s} onClick={() => preguntar(s)} disabled={pensando}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {burbujas.map((b, i) => (
              <div key={i} className={`asis-burbuja ${b.quien}`}>
                {b.quien === 'herramienta' ? <>Consultó: {b.texto}</> : b.texto}
              </div>
            ))}
            {pensando &&
              (enVivo ? (
                <div className="asis-burbuja ia escribiendo">{enVivo}</div>
              ) : (
                <div className="asis-burbuja ia pensando">Pensando en este equipo…</div>
              ))}
            <div ref={fin} />
          </div>

          <form
            className="asis-form"
            onSubmit={(e) => {
              e.preventDefault()
              preguntar(texto)
            }}
          >
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe tu pregunta…" aria-label="Pregunta al asistente" disabled={pensando} />
            <button type="submit" disabled={pensando || !texto.trim()}>
              Enviar
            </button>
          </form>
          {velocidad && <div className="asis-pie">Última respuesta: {velocidad} · inferencia local</div>}
        </section>
      )}
    </>
  )
}
