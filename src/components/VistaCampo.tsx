import { useMemo, useState } from 'react'
import { AMENAZA_LABEL, claveZona, NIVEL_COLOR, NIVEL_LABEL, NIVELES, type Nivel } from '../data/schema'
import type { Fila } from '../data/reto'
import type { Cita, EstadoCita } from '../data/supabase'
import {
  CANALES_CONTACTO,
  ordenarColaCampo,
  recomendarAgendamiento,
  simularComunicacion,
  telefonoSimulado,
  URGENCIA_COLOR,
  URGENCIA_LABEL,
  type CanalContacto,
  type CriterioOrdenCampo,
  type EventoComunicacion,
  type FranjaCita,
  type SimulacionEnvio,
} from '../model/agendamiento'
import type { InmuebleEvaluado } from '../model/prioritize'
import { fmt1 } from './format'

interface Props {
  inmuebles: InmuebleEvaluado[]
  hogares: Fila[]
  citas: Cita[]
  sesionEmail?: string | null
  onVerEnMapa: (zona: string, id: string) => void
  onAgendar: (c: Omit<Cita, 'id' | 'estado'>) => Promise<void>
  onActualizarCita: (id: number, cambios: Partial<Pick<Cita, 'estado' | 'fecha' | 'franja' | 'canal' | 'notas'>>) => Promise<void>
}

const CRITERIOS: { id: CriterioOrdenCampo; label: string }[] = [
  { id: 'riesgo', label: 'Calificación (mayor a menor)' },
  { id: 'vuln_social', label: 'Vuln. social' },
  { id: 'vuln_fisica', label: 'Vuln. física' },
  { id: 'sin_visita', label: 'Sin visita / datos faltantes' },
]

const ESTADO_LABEL: Record<EstadoCita, string> = {
  agendada: 'Agendada',
  confirmada: 'Confirmada',
  realizada: 'Realizada',
  reprogramada: 'Reprogramada',
  no_contactado: 'No contactado',
  cancelada: 'Cancelada',
}

const CANAL_ICONO: Record<CanalContacto, string> = {
  WhatsApp: '💬',
  SMS: '📩',
  Llamada: '📞',
  'Visita presencial': '🚶',
}

const CANAL_CLASE: Record<CanalContacto, string> = {
  WhatsApp: 'wa',
  SMS: 'sms',
  Llamada: 'tel',
  'Visita presencial': 'vis',
}

const EVENTO_LABEL: Record<EventoComunicacion, string> = {
  agendada: 'Agendamiento enviado',
  confirmada: 'Cita confirmada',
  reprogramada: 'Reprogramación enviada',
  no_contactado: 'Intento sin respuesta',
  realizada: 'Visita completada',
  cambio_canal: 'Escalamiento de canal',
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

const unicos = (xs: string[]) => [...new Set(xs)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'))

/**
 * Vista independiente del Funcionario de Campo:
 * - Filtra inmuebles por calificación exacta (rango 0–100 y nivel), zona y búsqueda.
 * - Permite seleccionar 1 o varios inmuebles para agendar citas eligiendo método óptimo (agente) o manual.
 * - Simula en vivo cada envío al celular (WhatsApp, SMS, Llamada) o visita presencial y lleva la agenda.
 */
export default function VistaCampo({ inmuebles, hogares, citas, sesionEmail, onVerEnMapa, onAgendar, onActualizarCita }: Props) {
  const [criterio, setCriterio] = useState<CriterioOrdenCampo>('riesgo')
  const [nivel, setNivel] = useState<Nivel | ''>('')
  const [zona, setZona] = useState('')
  const [minScore, setMinScore] = useState(0)
  const [maxScore, setMaxScore] = useState(100)
  const [soloSinCita, setSoloSinCita] = useState(false)
  const [buscar, setBuscar] = useState('')
  const [limite, setLimite] = useState(60)

  // Selección múltiple de inmuebles para agendar
  const [seleccionados, setSeleccionados] = useState<string[]>([])
  const [fecha, setFecha] = useState(mananaIso)
  const [franja, setFranja] = useState<FranjaCita>('manana')
  const [metodo, setMetodo] = useState<'agente' | CanalContacto>('agente')
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Pestaña derecha: Agendar | Agenda | Envíos simulados
  const [panelDer, setPanelDer] = useState<'agendar' | 'agenda' | 'envios'>('agendar')
  const [simulaciones, setSimulaciones] = useState<SimulacionEnvio[]>([])
  const [ultimaSim, setUltimaSim] = useState<SimulacionEnvio | null>(null)

  const telefonosPorInm = useMemo(() => {
    const m = new Map<string, string>()
    for (const h of hogares) {
      if (h.id_inmueble && !m.has(h.id_inmueble) && h.acepta_notificaciones === 'True' && h.telefono_enmascarado) {
        m.set(h.id_inmueble, h.telefono_enmascarado)
      }
    }
    return m
  }, [hogares])

  const telefonoDe = (id: string) => telefonosPorInm.get(id) ?? telefonoSimulado(id)

  const citasPorInm = useMemo(() => {
    const m = new Map<string, Cita>()
    for (const c of citas) if (c.estado !== 'cancelada' && !m.has(c.id_inmueble)) m.set(c.id_inmueble, c)
    return m
  }, [citas])

  const porId = useMemo(() => new Map(inmuebles.map((e) => [e.inmueble.id, e])), [inmuebles])
  const zonas = useMemo(() => unicos(inmuebles.map((e) => claveZona(e.inmueble))), [inmuebles])
  // Resumen por zona para elegir dónde planear visitas: críticos y cuántos siguen sin cita
  const resumenZonas = useMemo(() => {
    const m = new Map<string, { zona: string; criticos: number; altos: number; sinCita: number }>()
    for (const e of inmuebles) {
      if (e.inmueble.amenaza_tipo === 'ninguna') continue
      const k = claveZona(e.inmueble)
      const r = m.get(k) ?? { zona: k, criticos: 0, altos: 0, sinCita: 0 }
      if (e.riesgo.nivel === 'critico') r.criticos++
      if (e.riesgo.nivel === 'alto') r.altos++
      if ((e.riesgo.nivel === 'critico' || e.riesgo.nivel === 'alto') && !citasPorInm.has(e.inmueble.id)) r.sinCita++
      m.set(k, r)
    }
    return [...m.values()].sort((a, b) => b.criticos - a.criticos || b.altos - a.altos)
  }, [inmuebles, citasPorInm])
  const ordenados = useMemo(() => ordenarColaCampo(inmuebles, criterio), [inmuebles, criterio])

  const q = buscar.trim().toLowerCase()
  const filtrados = useMemo(
    () =>
      ordenados.filter((e) => {
        const sc = e.riesgo.score
        if (nivel && e.riesgo.nivel !== nivel) return false
        if (zona && claveZona(e.inmueble) !== zona) return false
        if (sc < minScore || sc > maxScore) return false
        if (soloSinCita && citasPorInm.has(e.inmueble.id)) return false
        if (q && !e.inmueble.id.toLowerCase().includes(q) && !e.inmueble.barrio.toLowerCase().includes(q)) return false
        return true
      }),
    [ordenados, nivel, zona, minScore, maxScore, soloSinCita, citasPorInm, q],
  )

  const selSet = useMemo(() => new Set(seleccionados), [seleccionados])
  const selEvaluados = useMemo(() => seleccionados.map((id) => porId.get(id)).filter((x): x is InmuebleEvaluado => !!x), [seleccionados, porId])
  const foco = selEvaluados[0] ?? filtrados[0] ?? null
  const recFoco = foco ? recomendarAgendamiento(foco) : null

  const toggleSel = (id: string) => {
    setSeleccionados((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    setPanelDer('agendar')
  }

  const seleccionarTop = (n: number) => {
    setSeleccionados(filtrados.slice(0, n).map((e) => e.inmueble.id))
    setPanelDer('agendar')
  }

  const registrarSim = (sims: SimulacionEnvio[]) => {
    if (!sims.length) return
    setUltimaSim(sims[0])
    setSimulaciones((prev) => [...sims, ...prev].slice(0, 80))
  }

  const agendarSeleccionados = async () => {
    const objetivo = selEvaluados.length ? selEvaluados : foco ? [foco] : []
    if (!objetivo.length || !fecha) return
    setGuardando(true)
    const nuevasSims: SimulacionEnvio[] = []
    try {
      for (const e of objetivo) {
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
          notaPersonalizada: notas.trim() || undefined,
          canalRespaldo: rec.canalRespaldo,
        })
        await onAgendar({
          id_inmueble: e.inmueble.id,
          fecha,
          franja,
          canal: canalElegido,
          canal_sugerido: rec.canalOptimo,
          urgencia: rec.urgencia,
          motivo: rec.motivoVisita,
          notas: notas.trim() || sim.mensaje.slice(0, 480),
        })
        nuevasSims.push(sim)
      }
      registrarSim(nuevasSims)
      setSeleccionados([])
      setNotas('')
    } finally {
      setGuardando(false)
    }
  }

  const cambiarEstado = async (c: Cita, estado: EstadoCita, extra?: Partial<Pick<Cita, 'fecha' | 'franja' | 'canal'>>) => {
    const ev = porId.get(c.id_inmueble)
    const rec = ev ? recomendarAgendamiento(ev) : null
    const nuevoCanal = extra?.canal ?? c.canal
    const nuevaFecha = extra?.fecha ?? c.fecha
    const nuevaFranja = extra?.franja ?? c.franja
    await onActualizarCita(c.id, { estado, ...extra })
    const evento: EventoComunicacion = extra?.canal && extra.canal !== c.canal ? 'cambio_canal' : estado === 'cancelada' ? 'no_contactado' : estado
    registrarSim([
      simularComunicacion({
        id_inmueble: c.id_inmueble,
        barrio: ev?.inmueble.barrio ?? 'Zona priorizada',
        canal: nuevoCanal,
        evento,
        fecha: nuevaFecha,
        franja: nuevaFranja,
        telefono: telefonoDe(c.id_inmueble),
        canalRespaldo: rec?.canalRespaldo ?? null,
      }),
    ])
  }

  const conteosNivel = useMemo(() => {
    const c: Record<Nivel, number> = { critico: 0, alto: 0, medio: 0, bajo: 0 }
    for (const e of inmuebles) c[e.riesgo.nivel]++
    return c
  }, [inmuebles])

  const previewFoco =
    foco && recFoco
      ? simularComunicacion({
          id_inmueble: foco.inmueble.id,
          barrio: foco.inmueble.barrio,
          canal: metodo === 'agente' ? recFoco.canalOptimo : !recFoco.autorizadoDigital && metodo !== 'Visita presencial' ? 'Visita presencial' : metodo,
          evento: 'agendada',
          fecha,
          franja,
          telefono: telefonoDe(foco.inmueble.id),
          notaPersonalizada: notas.trim() || undefined,
        })
      : null

  return (
    <div className="vista-campo">
      {/* Barra superior de resumen y filtros por calificación */}
      <section className="vc-top card">
        <div className="row between wrap gap">
          <div>
            <h2 className="vc-titulo">Agenda y programación de visitas de campo</h2>
            <span className="small muted">
              Filtra inmuebles por calificación de riesgo, selecciónalos (uno o varios) y agenda usando el método óptimo o manual ·{' '}
              {sesionEmail ? `Sesión: ${sesionEmail}` : 'Modo demo local'}
            </span>
          </div>
          <div className="row gap wrap">
            <button className={`pill ${nivel === '' ? 'on' : ''}`} onClick={() => setNivel('')}>
              Todos ({inmuebles.length})
            </button>
            {([...NIVELES].reverse() as Nivel[]).map((n) => (
              <button key={n} className={`pill ${nivel === n ? 'on' : ''}`} onClick={() => setNivel(nivel === n ? '' : n)}>
                <i className="punto-nivel" style={{ background: NIVEL_COLOR[n] }} />
                {NIVEL_LABEL[n]} ({conteosNivel[n]})
              </button>
            ))}
          </div>
        </div>

        <div className="vc-zonas" role="group" aria-label="Elegir zona">
          {resumenZonas.map((z) => (
            <button key={z.zona} className={`vc-zona ${zona === z.zona ? 'on' : ''}`} onClick={() => (setZona(zona === z.zona ? '' : z.zona), setLimite(60))} aria-pressed={zona === z.zona}>
              <b>{z.zona.replace(/^Z[A-Z]-\d+\s*/, '')}</b>
              <span>
                {z.criticos > 0 && <i style={{ color: NIVEL_COLOR.critico }}>{z.criticos} crít.</i>} {z.sinCita} por visitar
              </span>
            </button>
          ))}
        </div>

        <div className="vc-filtros">
          <input className="buscar" type="search" placeholder="Buscar por ID o barrio…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          <select className="buscar" value={zona} onChange={(e) => setZona(e.target.value)} aria-label="Zona">
            <option value="">Todas las zonas ({zonas.length})</option>
            {zonas.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
          <select className="buscar" value={criterio} onChange={(e) => setCriterio(e.target.value as CriterioOrdenCampo)} aria-label="Orden">
            {CRITERIOS.map((c) => (
              <option key={c.id} value={c.id}>
                Orden: {c.label}
              </option>
            ))}
          </select>
          <div className="vc-rango">
            <span className="small muted">Calificación:</span>
            <input className="vc-num" type="number" min={0} max={100} value={minScore} onChange={(e) => setMinScore(Math.max(0, Math.min(100, +e.target.value || 0)))} aria-label="Puntaje mínimo" />
            <span className="small muted">a</span>
            <input className="vc-num" type="number" min={0} max={100} value={maxScore} onChange={(e) => setMaxScore(Math.max(0, Math.min(100, +e.target.value || 100)))} aria-label="Puntaje máximo" />
          </div>
          <label className="small vc-check">
            <input type="checkbox" checked={soloSinCita} onChange={(e) => setSoloSinCita(e.target.checked)} />
            Solo sin cita
          </label>
        </div>
      </section>

      {/* Cuerpo en 2 columnas amplias */}
      <div className="vc-grid">
        {/* Columna izquierda: tabla/lista seleccionable de inmuebles */}
        <section className="vc-lista card">
          <div className="row between wrap gap vc-lista-head">
            <span className="small muted">
              Mostrando <b>{Math.min(limite, filtrados.length)}</b> de <b>{filtrados.length}</b> inmuebles · <b>{seleccionados.length}</b> seleccionados
            </span>
            <div className="row gap">
              <button className="btn" onClick={() => seleccionarTop(5)} disabled={!filtrados.length}>
                Seleccionar Top 5
              </button>
              <button className="btn" onClick={() => seleccionarTop(10)} disabled={!filtrados.length}>
                Top 10
              </button>
              {seleccionados.length > 0 && (
                <button className="btn" onClick={() => setSeleccionados([])}>
                  Limpiar selección
                </button>
              )}
            </div>
          </div>

          <div className="vc-tabla-wrap">
            <table className="vc-tabla">
              <thead>
                <tr>
                  <th style={{ width: 32 }}></th>
                  <th>Inmueble / Barrio</th>
                  <th>Calificación</th>
                  <th>Perfil</th>
                  <th>Método óptimo (Agente)</th>
                  <th>Estado</th>
                  <th></th>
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
                        <b>{i.id}</b> · {i.barrio}
                        <div className="small muted">
                          {AMENAZA_LABEL[i.amenaza_tipo]} · {i.personas} pers.
                          {i.reto?.construccion_nueva ? ' · Nueva 2026' : ''}
                          {i.reto?.imputado.length ? ' · Sin dato' : ''}
                        </div>
                      </td>
                      <td>
                        <span className="chip" style={{ background: NIVEL_COLOR[e.riesgo.nivel] }}>
                          {fmt1(e.riesgo.score)} · {NIVEL_LABEL[e.riesgo.nivel]}
                        </span>
                      </td>
                      <td className="small">
                        Estrato {i.estrato}
                        {i.reto?.hogares_sisben_a ? ' · SISBÉN A' : ''}
                        <div className="muted">
                          Vf {Math.round(e.riesgo.Vf * 100)} · Vs {Math.round(e.riesgo.Vs * 100)}
                        </div>
                      </td>
                      <td className="small">
                        <b>
                          {CANAL_ICONO[rec.canalOptimo]} {rec.canalOptimo}
                        </b>
                        <div className="muted">{URGENCIA_LABEL[rec.urgencia]}</div>
                      </td>
                      <td>
                        {cita ? (
                          <span className="tag ok">
                            {ESTADO_LABEL[cita.estado]} · {cita.fecha}
                          </span>
                        ) : (
                          <span className="small muted">Sin agendar</span>
                        )}
                      </td>
                      <td onClick={(ev) => ev.stopPropagation()}>
                        <button className="btn" onClick={() => onVerEnMapa(claveZona(i), i.id)} title="Ver ubicación en el mapa">
                          Mapa
                        </button>
                      </td>
                    </tr>
                  )
                })}
                {!filtrados.length && (
                  <tr>
                    <td colSpan={7} className="small muted" style={{ textAlign: 'center', padding: 20 }}>
                      Ningún inmueble coincide con los filtros de calificación.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {filtrados.length > limite && (
            <button className="btn" onClick={() => setLimite((l) => l + 60)}>
              Cargar más ({filtrados.length - limite} restantes)
            </button>
          )}
        </section>

        {/* Columna derecha: Agendar citas + Agenda programada + Envíos simulados */}
        <aside className="vc-der card">
          <div className="seg campo-sub tres" role="tablist">
            <button role="tab" aria-selected={panelDer === 'agendar'} className={panelDer === 'agendar' ? 'on' : ''} onClick={() => setPanelDer('agendar')}>
              Agendar ({selEvaluados.length || (foco ? 1 : 0)})
            </button>
            <button role="tab" aria-selected={panelDer === 'agenda'} className={panelDer === 'agenda' ? 'on' : ''} onClick={() => setPanelDer('agenda')}>
              Citas ({citas.length})
            </button>
            <button role="tab" aria-selected={panelDer === 'envios'} className={panelDer === 'envios' ? 'on' : ''} onClick={() => setPanelDer('envios')}>
              Envíos ({simulaciones.length})
            </button>
          </div>

          {ultimaSim && (
            <div className={`sim-card ${CANAL_CLASE[ultimaSim.canal]}`} role="status">
              <div className="row between gap">
                <b className="small">
                  {CANAL_ICONO[ultimaSim.canal]} {ultimaSim.canal} · {EVENTO_LABEL[ultimaSim.evento]}
                </b>
                <button className="close" onClick={() => setUltimaSim(null)} aria-label="Cerrar">
                  ×
                </button>
              </div>
              <div className="small muted">
                Para: <b>{ultimaSim.destino}</b> · {ultimaSim.hora}
              </div>
              <div className="sim-burbuja small">{ultimaSim.mensaje}</div>
              <div className="small sim-estado">{ultimaSim.estadoEntrega}</div>
              {ultimaSim.siguienteAccion && <div className="small sim-next">{ultimaSim.siguienteAccion}</div>}
            </div>
          )}

          {panelDer === 'agendar' && foco && recFoco && (
            <div className="vc-form">
              <div className="vc-sel-box">
                <div className="row between">
                  <b>
                    {selEvaluados.length > 1
                      ? `${selEvaluados.length} inmuebles seleccionados`
                      : `${foco.inmueble.id} · ${foco.inmueble.barrio}`}
                  </b>
                  <span className="chip" style={{ background: URGENCIA_COLOR[recFoco.urgencia] }}>
                    {URGENCIA_LABEL[recFoco.urgencia]}
                  </span>
                </div>
                <div className="small muted">
                  {selEvaluados.length > 1
                    ? selEvaluados.slice(0, 5).map((x) => x.inmueble.id).join(', ') + (selEvaluados.length > 5 ? ` y ${selEvaluados.length - 5} más` : '')
                    : recFoco.razon}
                </div>
                {selEvaluados.length <= 1 && (
                  <div className="campo-puntajes">
                    {recFoco.puntajes.map((p) => (
                      <div key={p.canal} className={`row between small ${!p.permitido ? 'muted' : ''}`}>
                        <span>
                          {CANAL_ICONO[p.canal]} {p.canal} {!p.permitido && '🔒 Ley 1581'}
                        </span>
                        <b>{p.puntaje}/100</b>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="row gap">
                <label className="small" style={{ flex: 1 }}>
                  Fecha de visita
                  <input className="buscar" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
                </label>
                <label className="small" style={{ flex: 1 }}>
                  Franja horaria
                  <select className="buscar" value={franja} onChange={(e) => setFranja(e.target.value as FranjaCita)}>
                    <option value="manana">Mañana (8:00–12:00)</option>
                    <option value="tarde">Tarde (14:00–17:30)</option>
                  </select>
                </label>
              </div>

              <label className="small">
                Método de comunicación
                <select className="buscar" value={metodo} onChange={(e) => setMetodo(e.target.value as 'agente' | CanalContacto)}>
                  <option value="agente">✨ Automático óptimo por inmueble ({recFoco.canalOptimo})</option>
                  {CANALES_CONTACTO.map((c) => (
                    <option key={c} value={c}>
                      {CANAL_ICONO[c]} {c}
                    </option>
                  ))}
                </select>
              </label>

              {previewFoco && (
                <div className={`sim-preview ${CANAL_CLASE[previewFoco.canal]}`}>
                  <div className="small muted">
                    Vista previa ({previewFoco.canal}) → <b>{previewFoco.destino}</b>
                  </div>
                  <div className="sim-burbuja small">{previewFoco.mensaje}</div>
                </div>
              )}

              <textarea
                className="buscar"
                rows={2}
                placeholder="Mensaje personalizado o notas para la cita (opcional)"
                maxLength={500}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
              />

              <button className="run" disabled={guardando || !fecha} onClick={agendarSeleccionados}>
                {guardando
                  ? 'Agendando y simulando envíos…'
                  : selEvaluados.length > 1
                    ? `📅 Agendar ${selEvaluados.length} citas y simular envíos`
                    : `📅 Agendar ${foco.inmueble.id} y simular envío`}
              </button>
            </div>
          )}

          {panelDer === 'agenda' && (
            <ul className="campo-lista vc-scroll">
              {citas.map((c) => {
                const ev = porId.get(c.id_inmueble)
                const rec = ev ? recomendarAgendamiento(ev) : null
                const respaldo = rec?.puntajes.find((p) => p.canal !== c.canal && p.permitido)?.canal ?? 'Visita presencial'
                return (
                  <li key={c.id} className="campo-card">
                    <div className="row between gap">
                      <div>
                        <b>
                          {c.id_inmueble} {ev ? `· ${ev.inmueble.barrio}` : ''}
                        </b>
                        <div className="small muted">
                          {c.fecha} · {c.franja === 'manana' ? 'Mañana' : 'Tarde'} · {CANAL_ICONO[c.canal]} {c.canal}
                        </div>
                      </div>
                      <span className="tag ok">{ESTADO_LABEL[c.estado]}</span>
                    </div>
                    <div className="row gap wrap">
                      {c.estado === 'agendada' && (
                        <button className="pill on" onClick={() => cambiarEstado(c, 'confirmada')}>
                          ✓ Confirmar
                        </button>
                      )}
                      {c.estado !== 'realizada' && (
                        <button
                          className="pill"
                          onClick={() => cambiarEstado(c, 'reprogramada', { fecha: siguienteDia(c.fecha), franja: c.franja === 'manana' ? 'tarde' : 'manana' })}
                        >
                          ↻ Reprogramar
                        </button>
                      )}
                      {c.estado !== 'no_contactado' && c.estado !== 'realizada' && (
                        <button className="pill" onClick={() => cambiarEstado(c, 'no_contactado')}>
                          ✕ No contactado
                        </button>
                      )}
                      {c.estado === 'no_contactado' && (
                        <button className="pill on" onClick={() => cambiarEstado(c, 'agendada', { canal: respaldo })}>
                          {CANAL_ICONO[respaldo]} Escalar a {respaldo}
                        </button>
                      )}
                      {c.estado !== 'realizada' && (
                        <button className="pill on" onClick={() => cambiarEstado(c, 'realizada')}>
                          📋 Realizada
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
              {!citas.length && <li className="small muted">Aún no hay citas programadas.</li>}
            </ul>
          )}

          {panelDer === 'envios' && (
            <ul className="campo-lista vc-scroll">
              {simulaciones.map((s) => (
                <li key={s.id} className={`sim-card ${CANAL_CLASE[s.canal]}`}>
                  <div className="row between gap">
                    <b className="small">
                      {CANAL_ICONO[s.canal]} {s.canal} · {s.id_inmueble}
                    </b>
                    <span className="small muted">{s.hora}</span>
                  </div>
                  <div className="small muted">
                    {EVENTO_LABEL[s.evento]} → <b>{s.destino}</b>
                  </div>
                  <div className="sim-burbuja small">{s.mensaje}</div>
                  <div className="small sim-estado">{s.estadoEntrega}</div>
                </li>
              ))}
              {!simulaciones.length && <li className="small muted">Los envíos simulados aparecerán aquí al agendar o actualizar citas.</li>}
            </ul>
          )}
        </aside>
      </div>
    </div>
  )
}
