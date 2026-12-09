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
  seleccionado: string | null
  onSelect: (zona: string, id: string) => void
  onAgendar: (c: Omit<Cita, 'id' | 'estado'>) => Promise<void>
  onActualizarCita: (id: number, cambios: Partial<Pick<Cita, 'estado' | 'fecha' | 'franja' | 'canal' | 'notas'>>) => Promise<void>
}

const CRITERIOS: { id: CriterioOrdenCampo; label: string }[] = [
  { id: 'riesgo', label: 'Riesgo total' },
  { id: 'vuln_social', label: 'Vuln. social' },
  { id: 'vuln_fisica', label: 'Vuln. física' },
  { id: 'sin_visita', label: 'Sin visita' },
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
  cambio_canal: 'Cambio de canal / respaldo',
}

const fechaSugerida = (plazoDias: number) => {
  const d = new Date()
  d.setDate(d.getDate() + (plazoDias <= 2 ? 1 : plazoDias <= 7 ? 2 : 5))
  return d.toISOString().slice(0, 10)
}

const siguienteDia = (fechaIso: string) => {
  const d = new Date(`${fechaIso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return fechaSugerida(2)
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

const unicos = (xs: string[]) => [...new Set(xs)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'))

/**
 * Vista operativa del Funcionario de Campo:
 * - Ordena inmuebles por riesgo total, vulnerabilidad social/física o falta de visita.
 * - Ejecuta el agente de recomendación de canal (riesgo + estrato + SISBÉN + Ley 1581).
 * - Simula en vivo el envío por celular (WhatsApp, SMS, Llamada) o visita presencial ante cada cambio.
 */
export default function CampoPanel({ inmuebles, hogares, citas, seleccionado, onSelect, onAgendar, onActualizarCita }: Props) {
  const [subvista, setSubvista] = useState<'cola' | 'agenda' | 'envios'>('cola')
  const [criterio, setCriterio] = useState<CriterioOrdenCampo>('riesgo')
  const [zona, setZona] = useState('')
  const [nivel, setNivel] = useState<Nivel | ''>('')
  const [buscar, setBuscar] = useState('')
  const [limite, setLimite] = useState(30)

  // Estado del formulario rápido de agendamiento
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  const [fecha, setFecha] = useState('')
  const [franja, setFranja] = useState<FranjaCita>('manana')
  const [canal, setCanal] = useState<CanalContacto>('Visita presencial')
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Bitácora de simulaciones de comunicación (en vivo para el ejercicio)
  const [simulaciones, setSimulaciones] = useState<SimulacionEnvio[]>([])
  const [ultimaSim, setUltimaSim] = useState<SimulacionEnvio | null>(null)

  const telefonosPorInm = useMemo(() => {
    const m = new Map<string, string>()
    for (const h of hogares) {
      const id = h.id_inmueble
      if (!id || m.has(id)) continue
      if (h.acepta_notificaciones === 'True' && h.telefono_enmascarado) m.set(id, h.telefono_enmascarado)
    }
    return m
  }, [hogares])

  const telefonoDe = (idInmueble: string) => telefonosPorInm.get(idInmueble) ?? telefonoSimulado(idInmueble)

  const citasPorInm = useMemo(() => {
    const m = new Map<string, Cita>()
    for (const c of citas) {
      if (c.estado !== 'cancelada' && !m.has(c.id_inmueble)) m.set(c.id_inmueble, c)
    }
    return m
  }, [citas])

  const porId = useMemo(() => new Map(inmuebles.map((e) => [e.inmueble.id, e])), [inmuebles])
  const zonas = useMemo(() => unicos(inmuebles.map((e) => claveZona(e.inmueble))), [inmuebles])
  const ordenados = useMemo(() => ordenarColaCampo(inmuebles, criterio), [inmuebles, criterio])

  const q = buscar.trim().toLowerCase()
  const filtrados = useMemo(
    () =>
      ordenados.filter(
        (e) =>
          (!zona || claveZona(e.inmueble) === zona) &&
          (!nivel || e.riesgo.nivel === nivel) &&
          (!q || e.inmueble.id.toLowerCase().includes(q) || e.inmueble.barrio.toLowerCase().includes(q)),
      ),
    [ordenados, zona, nivel, q],
  )

  const registrarSimulacion = (sim: SimulacionEnvio) => {
    setUltimaSim(sim)
    setSimulaciones((prev) => [sim, ...prev].slice(0, 50))
  }

  const abrirFormulario = (e: InmuebleEvaluado) => {
    const rec = recomendarAgendamiento(e)
    setAbiertoId(e.inmueble.id)
    setFecha(fechaSugerida(rec.plazoDias))
    setFranja(rec.franjaSugerida)
    setCanal(rec.canalOptimo)
    setNotas('')
    onSelect(claveZona(e.inmueble), e.inmueble.id)
  }

  const guardar = async (e: InmuebleEvaluado) => {
    const rec = recomendarAgendamiento(e)
    setGuardando(true)
    try {
      const sim = simularComunicacion({
        id_inmueble: e.inmueble.id,
        barrio: e.inmueble.barrio,
        canal,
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
        canal,
        canal_sugerido: rec.canalOptimo,
        urgencia: rec.urgencia,
        motivo: rec.motivoVisita,
        notas: notas.trim() || sim.mensaje.slice(0, 480),
      })
      registrarSimulacion(sim)
      setAbiertoId(null)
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
    registrarSimulacion(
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
    )
  }

  return (
    <div className="campo-panel">
      <div className="seg campo-sub tres" role="tablist">
        <button role="tab" aria-selected={subvista === 'cola'} className={subvista === 'cola' ? 'on' : ''} onClick={() => setSubvista('cola')}>
          Cola
        </button>
        <button role="tab" aria-selected={subvista === 'agenda'} className={subvista === 'agenda' ? 'on' : ''} onClick={() => setSubvista('agenda')}>
          Citas ({citas.length})
        </button>
        <button role="tab" aria-selected={subvista === 'envios'} className={subvista === 'envios' ? 'on' : ''} onClick={() => setSubvista('envios')}>
          Envíos ({simulaciones.length})
        </button>
      </div>

      {ultimaSim && (
        <div className={`sim-card ${CANAL_CLASE[ultimaSim.canal]}`} role="status" aria-live="polite">
          <div className="row between gap">
            <b className="small">
              {CANAL_ICONO[ultimaSim.canal]} {ultimaSim.canal} · {EVENTO_LABEL[ultimaSim.evento]}
            </b>
            <button className="close" onClick={() => setUltimaSim(null)} aria-label="Cerrar aviso">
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

      {subvista === 'cola' && (
        <>
          <div className="campo-orden">
            <span className="small muted">Ordenar por:</span>
            <div className="row gap wrap">
              {CRITERIOS.map((c) => (
                <button key={c.id} className={`pill ${criterio === c.id ? 'on' : ''}`} onClick={() => setCriterio(c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="filtros">
            <input className="buscar" type="search" placeholder="Buscar ID o barrio…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
            <select className="buscar" value={zona} onChange={(e) => setZona(e.target.value)} aria-label="Zona">
              <option value="">Todas las zonas</option>
              {zonas.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
            <select className="buscar" value={nivel} onChange={(e) => setNivel(e.target.value as Nivel | '')} aria-label="Nivel">
              <option value="">Todos los niveles</option>
              {[...NIVELES].reverse().map((n) => (
                <option key={n} value={n}>
                  {NIVEL_LABEL[n]}
                </option>
              ))}
            </select>
          </div>

          <div className="small muted">
            {filtrados.length.toLocaleString('es-CO')} inmuebles · agente analiza riesgo, estrato, SISBÉN y Ley 1581
          </div>

          <ul className="campo-lista">
            {filtrados.slice(0, limite).map((e) => {
              const i = e.inmueble
              const rec = recomendarAgendamiento(e)
              const cita = citasPorInm.get(i.id)
              const abierto = abiertoId === i.id
              const tel = telefonoDe(i.id)
              const preview = abierto
                ? simularComunicacion({
                    id_inmueble: i.id,
                    barrio: i.barrio,
                    canal,
                    evento: 'agendada',
                    fecha: fecha || fechaSugerida(rec.plazoDias),
                    franja,
                    telefono: tel,
                    notaPersonalizada: notas.trim() || undefined,
                  })
                : null

              return (
                <li key={i.id} className={`campo-card ${i.id === seleccionado ? 'sel' : ''}`}>
                  <div className="row between gap" onClick={() => onSelect(claveZona(i), i.id)} style={{ cursor: 'pointer' }}>
                    <div>
                      <b>
                        {i.id} · {i.barrio}
                      </b>
                      <div className="small muted">
                        {AMENAZA_LABEL[i.amenaza_tipo]} · Estrato {i.estrato}
                        {i.reto?.hogares_sisben_a ? ' · SISBÉN A' : ''} · {i.personas} pers.
                      </div>
                    </div>
                    <span className="chip" style={{ background: NIVEL_COLOR[e.riesgo.nivel] }}>
                      {fmt1(e.riesgo.score)}
                    </span>
                  </div>

                  <div className="campo-agente">
                    <div className="row between gap wrap">
                      <span className="campo-canal">
                        {CANAL_ICONO[rec.canalOptimo]} Agente: <b>{rec.canalOptimo}</b>
                        {rec.canalRespaldo ? <span className="muted"> · respaldo {rec.canalRespaldo}</span> : null}
                      </span>
                      <span className="chip" style={{ background: URGENCIA_COLOR[rec.urgencia] }}>
                        {URGENCIA_LABEL[rec.urgencia]}
                      </span>
                    </div>
                    <div className="small muted">{rec.razon}</div>
                    <details className="campo-detalle">
                      <summary className="small">Ver evaluación de canales y destino</summary>
                      <div className="small muted mt-sm">
                        Contacto: <b>{rec.autorizadoDigital ? tel : 'Solo visita presencial (Ley 1581)'}</b>
                      </div>
                      <div className="campo-puntajes">
                        {rec.puntajes.map((p) => (
                          <div key={p.canal} className={`row between small ${!p.permitido ? 'muted' : ''}`}>
                            <span>
                              {CANAL_ICONO[p.canal]} {p.canal} {!p.permitido && '🔒'}
                            </span>
                            <b>{p.puntaje}/100</b>
                          </div>
                        ))}
                      </div>
                    </details>
                  </div>

                  <div className="row between gap mt-sm">
                    {cita ? (
                      <span className="tag ok">
                        {ESTADO_LABEL[cita.estado]} · {cita.fecha} ({cita.canal})
                      </span>
                    ) : (
                      <span className="small muted">{rec.motivoVisita}</span>
                    )}
                    <button className="btn" onClick={() => (abierto ? setAbiertoId(null) : abrirFormulario(e))}>
                      {abierto ? 'Cerrar' : cita ? 'Reagendar' : '📅 Agendar'}
                    </button>
                  </div>

                  {abierto && preview && (
                    <div className="campo-form">
                      <div className="row gap">
                        <label className="small" style={{ flex: 1 }}>
                          Fecha
                          <input className="buscar" type="date" value={fecha} onChange={(ev) => setFecha(ev.target.value)} />
                        </label>
                        <label className="small" style={{ flex: 1 }}>
                          Franja
                          <select className="buscar" value={franja} onChange={(ev) => setFranja(ev.target.value as FranjaCita)}>
                            <option value="manana">Mañana (8–12)</option>
                            <option value="tarde">Tarde (14–17:30)</option>
                          </select>
                        </label>
                      </div>
                      <label className="small">
                        Método de comunicación (agente: {rec.canalOptimo})
                        <select className="buscar" value={canal} onChange={(ev) => setCanal(ev.target.value as CanalContacto)}>
                          {CANALES_CONTACTO.map((c) => {
                            const info = rec.puntajes.find((p) => p.canal === c)
                            return (
                              <option key={c} value={c} disabled={info ? !info.permitido : false}>
                                {CANAL_ICONO[c]} {c} {info ? `(${info.permitido ? `${info.puntaje}/100` : 'Bloqueado Ley 1581'})` : ''}
                              </option>
                            )
                          })}
                        </select>
                      </label>
                      <div className={`sim-preview ${CANAL_CLASE[canal]}`}>
                        <div className="small muted">
                          Vista previa {canal} → <b>{preview.destino}</b>
                        </div>
                        <div className="sim-burbuja small">{preview.mensaje}</div>
                      </div>
                      <textarea
                        className="buscar"
                        rows={2}
                        placeholder="Personalizar mensaje o notas (opcional)"
                        maxLength={500}
                        value={notas}
                        onChange={(ev) => setNotas(ev.target.value)}
                      />
                      <button className="run" disabled={guardando || !fecha} onClick={() => guardar(e)}>
                        {guardando ? 'Enviando simulación…' : `${CANAL_ICONO[canal]} Agendar y simular envío por ${canal}`}
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
            {!filtrados.length && <li className="small muted">Ningún inmueble coincide con los filtros.</li>}
          </ul>

          {filtrados.length > limite && (
            <button className="btn" onClick={() => setLimite((l) => l + 40)}>
              Ver más ({(filtrados.length - limite).toLocaleString('es-CO')} restantes)
            </button>
          )}
        </>
      )}

      {subvista === 'agenda' && (
        <ul className="campo-lista">
          {citas.map((c) => {
            const ev = porId.get(c.id_inmueble)
            const rec = ev ? recomendarAgendamiento(ev) : null
            const respaldo = rec?.puntajes.find((p) => p.canal !== c.canal && p.permitido)?.canal ?? 'Visita presencial'
            return (
              <li key={c.id} className="campo-card">
                <div
                  className="row between gap"
                  onClick={() => ev && onSelect(claveZona(ev.inmueble), c.id_inmueble)}
                  style={{ cursor: ev ? 'pointer' : 'default' }}
                >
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
                {c.motivo && <div className="small">{c.motivo}</div>}
                <div className="row gap wrap mt-sm">
                  {c.estado === 'agendada' && (
                    <button className="pill on" onClick={() => cambiarEstado(c, 'confirmada')}>
                      ✓ Simular confirmación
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
                      📋 Marcar realizada
                    </button>
                  )}
                </div>
              </li>
            )
          })}
          {!citas.length && <li className="small muted">Aún no hay citas agendadas. Elige un inmueble en «Cola».</li>}
        </ul>
      )}

      {subvista === 'envios' && (
        <ul className="campo-lista">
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
              {s.siguienteAccion && <div className="small sim-next">{s.siguienteAccion}</div>}
            </li>
          ))}
          {!simulaciones.length && (
            <li className="small muted">
              Aquí aparecerá cada mensaje de WhatsApp, SMS, llamada o visita simulada al agendar o cambiar el estado de una cita.
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
