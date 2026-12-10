import { useEffect, useRef, useState } from 'react'
import type { Visita } from '../data/supabase'
import { AMENAZA_LABEL, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_COLOR, NIVEL_LABEL, type Medida } from '../data/schema'
import { ACCION_MITIGAR } from '../model/measures'
import { COLOR_AMENAZA, Icono } from './iconos'
import { plural } from './plural'
import { principalesFactores, soloMonitoreo, type InmuebleEvaluado, type Zona } from '../model/prioritize'
import type { Pesos } from '../model/risk'
import { BarraNiveles } from './KeyAnswers'
import { fmt1, fmt2, fmtCOP } from './format'
import { TIPO_REPORTE_LABEL, type Reporte } from '../data/reportes'
import { codigoDane, fuenteLegible, TIPO_FUENTE_LABEL, VARIABLES_FUENTE } from '../data/fuentes'
import { ETIQUETA_VARIABLE } from './etiquetas'
import { imprimirFicha, imprimirFichaTecnica } from './ficha'
import { recomendarAgendamiento, URGENCIA_COLOR, URGENCIA_LABEL } from '../model/agendamiento'

interface Props {
  zona: Zona
  inmueble: InmuebleEvaluado | null
  pesos: Pesos
  /** 'manzanas' con datos reales agregados, 'inmuebles' con datos por predio */
  unidad?: string
  reportes?: Reporte[]
  onBorrarReporte?: (id: string) => void
  alerta?: 'naranja' | 'roja'
  /** Consulta pública: solo agregados de la zona, sin detalle por inmueble */
  publico?: boolean
  posicion?: number
  /** Registrar visita de campo (solo con sesión de funcionario en Supabase) */
  onVisita?: (v: Visita) => Promise<void>
  /** Abrir vista de Funcionario de Campo para agendar este inmueble */
  onAgendarEnCampo?: () => void
  /** El plan ya se ejecutó: la zona muestra qué se hizo y cómo bajó su riesgo */
  ejecutado?: boolean
  onClose: () => void
}

const QUE_SE_HACE: Record<Medida, (z: Zona) => string> = {
  reubicar: (z) =>
    `Se reubican ${plural(z.reubicados, 'hogar', 'hogares')} en riesgo crítico a vivienda segura${z.amenazaDominante !== 'ninguna' ? ` y el resto de la zona se protege con ${ACCION_MITIGAR[z.amenazaDominante]}` : ''}.`,
  mitigar: (z) => (z.amenazaDominante !== 'ninguna' ? `Obra que ataca la causa: ${ACCION_MITIGAR[z.amenazaDominante]}.` : 'Obras de mitigación en la zona.'),
  comunicar: () => 'Alerta temprana, simulacros y plan comunitario con los hogares más vulnerables.',
  vigilar: () => 'Monitoreo comunitario y control de la ocupación (visita técnica a construcciones nuevas).',
}

function QueSeHizo({ z, unidad }: { z: Zona; unidad: string }) {
  const crit = unidad === 'manzanas' ? 'Manzanas críticas' : 'Inmuebles críticos'
  if (!z.enPlan) {
    return (
      <div className="que-se-hizo fuera">
        <b>Sin intervención con este presupuesto</b>
        <span className="small">La zona quedó después del límite del presupuesto. Súbelo para incluirla en el plan.</span>
      </div>
    )
  }
  const grupos = (Object.keys(z.grupos) as Medida[]).filter((m) => z.grupos[m])
  return (
    <div className="que-se-hizo">
      <b>
        <Icono n="check" size={15} grosor={2.6} /> Qué se hizo en esta zona
      </b>
      <p className="small">
        <b>{MEDIDA_LABEL[z.medida]}:</b> {QUE_SE_HACE[z.medida](z)}
        {z.puntuales > 0 && ` Además, ${plural(z.puntuales, 'inmueble crítico', 'inmuebles críticos')} con mitigación puntual.`}
      </p>
      {grupos.length > 1 && (
        <p className="small muted">
          Por inmueble: {grupos.map((m) => `${MEDIDA_LABEL[m].toLowerCase()} ${z.grupos[m]}`).join(' · ')}
        </p>
      )}
      <ul className="que-se-hizo-res small">
        <li>
          {crit}: <b>{z.niveles.critico}</b> → <b className="ok">{z.nivelesDespues.critico}</b>
        </li>
        <li>
          Riesgo medio: <b>{fmt1(z.scoreMedio)}</b> → <b className="ok">{fmt1(z.scoreMedioDespues)}</b>
        </li>
        <li>
          Inversión: <b>{fmtCOP(z.costo)}</b>
        </li>
      </ul>
    </div>
  )
}

const MATERIALES = ['Bloque/concreto', 'Mixto', 'Bahareque', 'Madera', 'Materiales recuperados']

/** Registro de visita de campo desde el celular: actualiza estado y material y recalcula el riesgo. */
function FormVisita({ id, onVisita }: { id: string; onVisita: (v: Visita) => Promise<void> }) {
  const [abierto, setAbierto] = useState(false)
  const [estado, setEstado] = useState<Visita['estado_estructural']>(null)
  const [material, setMaterial] = useState('')
  const [notas, setNotas] = useState('')
  const [msg, setMsg] = useState('')
  if (!abierto)
    return (
      <button className="btn" onClick={() => (setAbierto(true), setMsg(''))}>
        📋 Registrar visita de campo
      </button>
    )
  return (
    <div className="visita">
      <b className="small">Visita a {id} · hoy</b>
      <div className="row gap wrap">
        {(['Bueno', 'Regular', 'Malo'] as const).map((e) => (
          <button key={e} type="button" className={`pill ${estado === e ? 'on' : ''}`} onClick={() => setEstado(e)}>
            {e}
          </button>
        ))}
      </div>
      <select className="buscar" value={material} onChange={(e) => setMaterial(e.target.value)} aria-label="Material predominante">
        <option value="">Material: sin cambio</option>
        {MATERIALES.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      <input className="buscar" placeholder="Notas (opcional)" maxLength={500} value={notas} onChange={(e) => setNotas(e.target.value)} />
      <div className="row gap">
        <button
          className="run"
          disabled={!estado && !material}
          onClick={() =>
            onVisita({ id_inmueble: id, fecha: new Date().toISOString().slice(0, 10), estado_estructural: estado, material_predominante: material || null, notas: notas.trim() }).then(
              () => (setAbierto(false), setMsg('Visita guardada: el riesgo se recalculó.')),
              (e) => setMsg((e as Error).message),
            )
          }
        >
          Guardar visita
        </button>
        <button className="btn" onClick={() => setAbierto(false)}>
          Cancelar
        </button>
      </div>
      {msg && <span className="small aviso-dato">{msg}</span>}
    </div>
  )
}

const ETIQ = ETIQUETA_VARIABLE

/** De dónde sale cada dato de la manzana: oficial, dato abierto o estimado. */
function Trazabilidad({ fuentes, id }: { fuentes: Record<string, string>; id: string }) {
  const filas = VARIABLES_FUENTE.filter(([k]) => fuentes[k]).map(([k, etiqueta]) => ({ k, etiqueta, ...fuenteLegible(fuentes[k]) }))
  const estimados = filas.filter((f) => f.tipo === 'estimado').length
  const dane = codigoDane(id)
  return (
    <details className="traza">
      <summary>
        De dónde sale cada dato
        <span className="muted"> · {filas.length - estimados} medidos, {estimados} estimados</span>
      </summary>
      <dl>
        {filas.map((f) => (
          <div key={f.k}>
            <dt>{f.etiqueta}</dt>
            <dd>
              <span className={`tipo-fuente ${f.tipo}`}>{TIPO_FUENTE_LABEL[f.tipo]}</span> {f.texto}
            </dd>
          </div>
        ))}
      </dl>
      <p className="small muted">
        {dane && (
          <>
            Código DANE de la manzana: <code>{dane}</code>.{' '}
          </>
        )}
        Métodos, licencias y fechas en{' '}
        <a href="/data/real/FUENTES.md" target="_blank" rel="noreferrer">
          FUENTES.md
        </a>
        .
      </p>
    </details>
  )
}

function Desglose({ e, z, pesos, unidad, posicion, onVisita, onAgendarEnCampo }: { e: InmuebleEvaluado; z: Zona; pesos: Pesos; unidad: string; posicion?: number; onVisita?: (v: Visita) => Promise<void>; onAgendarEnCampo?: () => void }) {
  const r = e.riesgo
  const i = e.inmueble
  const rec = recomendarAgendamiento(e)
  return (
    <div className="desglose">
      <div className="row between">
        <b>
          {unidad === 'manzanas' ? 'Manzana' : 'Inmueble'} {i.id}
          {posicion ? <span className="muted"> · posición {posicion}</span> : null}
        </b>
        <span className="chip" style={{ background: NIVEL_COLOR[r.nivel] }}>
          {fmt1(r.score)} · {NIVEL_LABEL[r.nivel]}
        </span>
      </div>
      <div className="small muted">
        {AMENAZA_LABEL[i.amenaza_tipo]} · {plural(i.personas, 'persona')} en {plural(i.hogares, 'hogar', 'hogares')} · estrato {i.estrato} · {plural(i.pisos, 'piso')}
        {i.informal ? ' · informal' : ''}
      </div>
      <div className="small">
        Lo que más pesa: <b>{principalesFactores(e, pesos.fisica, 3).map((k) => ETIQ[k] ?? k).join(', ') || 'la amenaza del sitio'}</b>
      </div>
      <div className="small">
        Factor dominante: <b>{r.dominante === 'fisica' ? 'vulnerabilidad física' : 'vulnerabilidad social'}</b>. Medida:{' '}
        <b>{MEDIDA_LABEL[e.medida]}</b>
        {e.enPlan ? (
          <>
            {' '}→ riesgo {fmt1(r.score)} → <b>{fmt1(e.scoreDespues)}</b> ({NIVEL_LABEL[e.nivelDespues]})
          </>
        ) : (
          e.medida === 'vigilar' ? ' (monitoreo comunitario, sin obra)' : ' (zona fuera del presupuesto actual)'
        )}
      </div>
      {i.reto?.imputado.length ? (
        <div className="small aviso-dato">Sin dato de {i.reto.imputado.join(' y ')}: se usó un valor conservador y se programa visita técnica.</div>
      ) : null}
      {i.reto?.construccion_nueva && <div className="small aviso-dato">Construcción nueva de 2026 en zona de amenaza: control de la ocupación.</div>}
      <details className="desglose-mas">
        <summary>Ver detalle del puntaje</summary>
        <div className="formula">
          {fmt1(r.score)} = 100 × A <b>{fmt2(r.A)}</b> × ({fmt2(pesos.fisica)}·Vf <b>{fmt2(r.Vf)}</b> + {fmt2(1 - pesos.fisica)}·Vs{' '}
          <b>{fmt2(r.Vs)}</b>)
        </div>
        {r.multClima !== 1 && (
          <div className="small">
            Amenaza {fmt2(r.Abase)} (estructural) × <b>{fmt2(r.multClima)}</b> (clima NASA POWER) = <b>{fmt2(r.A)}</b>
          </div>
        )}
        {r.detalle.amenaza && (
          <div className="small">
            Amenaza {fmt2(r.Abase)} ={' '}
            {Object.entries(r.detalle.amenaza)
              .map(([k, v], j) => `${j ? (v >= 0 ? '+ ' : '− ') : ''}${ETIQ[k] ?? k} ${fmt2(Math.abs(v))}`)
              .join(' ')}
          </div>
        )}
        {i.reto && (
          <div className="small muted">
            {i.barrio} · {i.reto.material ?? 'material sin dato'} · estado {i.reto.estado ?? 'sin dato'} · {i.reto.eventos_previos} eventos previos
            {i.amenaza_tipo === 'inundacion' && i.reto.distancia_cauce_m != null && ` · ${i.reto.distancia_cauce_m} m del cauce`}
            {i.amenaza_tipo === 'deslizamiento' && ` · pendiente ${i.reto.pendiente_pct}%`}
            {i.amenaza_tipo === 'incendio' && i.reto.distancia_vegetacion_m != null && ` · ${i.reto.distancia_vegetacion_m} m de la vegetación`}
            {` · ${i.reto.menores_5} menores de 5, ${i.reto.adultos_mayores} adultos mayores, ${i.reto.discapacidad} con discapacidad`}
            {i.reto.ultima_visita ? ` · visitado ${i.reto.ultima_visita}` : ' · nunca visitado'}
          </div>
        )}
        <div className="cols">
          {(['fisica', 'social'] as const).map((k) => (
            <div key={k}>
              <div className="small eyebrow">{k === 'fisica' ? 'Vulnerabilidad física' : 'Vulnerabilidad social'}</div>
              {Object.entries(r.detalle[k]).map(([n, v]) => (
                <div key={n} className="factor">
                  <span>{ETIQ[n] ?? n}</span>
                  <div className="mini">
                    <div style={{ width: `${v * 100 * 2.2}%` }} />
                  </div>
                  <span className="small">{fmt2(v)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        {i.riesgo_pot && (
          <div className="small contraste-pot">
            {i.riesgo_pot === 'ninguna' ? (
              <>Contraste: el mapa oficial de riesgo del Distrito no la incluye en ninguna área en riesgo{i.amenaza_tipo === 'incendio' ? ' (ese mapa no cubre el incendio de vegetación)' : ''}.</>
            ) : (
              <>
                Contraste: el mapa oficial de riesgo del Distrito la pone en riesgo <b>{i.riesgo_pot}</b>.
              </>
            )}{' '}
            <span className="muted">Fuente: «Áreas en riesgo» del Distrito de Barranquilla, según el POT vigente.</span>
          </div>
        )}
        {i.fuentes && <Trazabilidad fuentes={i.fuentes} id={i.id} />}
        <div className="small muted">
          <b>Por qué ese canal:</b> {rec.razon}
        </div>
      </details>
      <div className="campo-agente">
        <div className="row between gap wrap">
          <span className="campo-canal">
            <b>Contacto óptimo: {rec.canalOptimo}</b>
            {rec.canalRespaldo ? <span className="muted"> · respaldo {rec.canalRespaldo}</span> : null}
          </span>
          <span className="chip" style={{ background: URGENCIA_COLOR[rec.urgencia] }}>
            {URGENCIA_LABEL[rec.urgencia]}
          </span>
        </div>
      </div>
      <div className="row gap wrap">
        {i.reto && (
          <button className="btn" onClick={() => imprimirFicha(e, z, pesos.fisica)}>
            🖨 Ficha para la familia
          </button>
        )}
        <button className="btn" onClick={() => imprimirFichaTecnica(e, z, pesos.fisica, posicion)} title="Abre la ficha técnica para imprimir o guardar como PDF">
          📄 Ficha técnica (PDF)
        </button>
        {onAgendarEnCampo && (
          <button className="btn" onClick={onAgendarEnCampo}>
            📅 Agendar cita
          </button>
        )}
        {i.reto && onVisita && <FormVisita key={i.id} id={i.id} onVisita={onVisita} />}
      </div>
    </div>
  )
}

export default function ZonePanel({ zona: z, inmueble, pesos, unidad = 'inmuebles', reportes = [], onBorrarReporte, alerta, publico = false, posicion, onVisita, onAgendarEnCampo, ejecutado = false, onClose }: Props) {
  const ref = useRef<HTMLElement>(null)
  const [verDetalle, setVerDetalle] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.scrollTop = 0
    if (window.matchMedia('(max-width: 760px)').matches) {
      if (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [z.barrio, inmueble?.inmueble.id])
  return (
    <aside ref={ref} className="panel card">
      <button className="close" onClick={onClose} aria-label="Cerrar">
        ×
      </button>
      {!publico && inmueble && (
        <Desglose e={inmueble} z={z} pesos={pesos} unidad={unidad} posicion={posicion} onVisita={onVisita} onAgendarEnCampo={onAgendarEnCampo} />
      )}
      <div className="eyebrow">
        Prioridad {z.orden}, {/^localidad /i.test(z.localidad) ? z.localidad : `localidad ${z.localidad}`}
      </div>
      <h2>{z.barrio}</h2>
      <div className="row gap">
        <span className="chip lg con-icono" style={{ background: MEDIDA_COLOR[z.medida] }}>
          <Icono n={z.medida} size={15} grosor={2.6} />
          {MEDIDA_LABEL[z.medida]}
        </span>
        <span className="muted small con-icono">
          <Icono n={z.amenazaDominante} size={14} color={COLOR_AMENAZA[z.amenazaDominante]} grosor={2.4} />
          {AMENAZA_LABEL[z.amenazaDominante]} dominante
        </span>
        {soloMonitoreo(z) ? <span className="tag">Monitoreo sin costo</span> : z.enPlan ? <span className="tag ok">En el plan</span> : <span className="tag">Fuera de presupuesto</span>}
      </div>
      {ejecutado && !publico && !soloMonitoreo(z) && <QueSeHizo z={z} unidad={unidad} />}
      {alerta && <div className={`alerta-zona ${alerta}`}><Icono n="alerta" size={15} /> Alerta {alerta} con el clima seleccionado: avisar a la comunidad.</div>}
      <p className="razon">{verDetalle ? z.razon : (z.razon.match(/^[^.]*\./)?.[0] ?? z.razon)}</p>
      <div className="zona-simple">
        <div>
          <b>{z.personasExpuestas.toLocaleString('es-CO')}</b>
          <span>personas</span>
        </div>
        <div>
          <b>
            {z.niveles.critico} → {z.enPlan ? z.nivelesDespues.critico : z.niveles.critico}
          </b>
          <span>{unidad === 'manzanas' ? 'críticas con el plan' : 'críticos con el plan'}</span>
        </div>
        <div>
          <b>{fmtCOP(z.costo)}</b>
          <span>costo</span>
        </div>
      </div>
      <button className="btn ver-detalle" onClick={() => setVerDetalle((v) => !v)} aria-expanded={verDetalle}>
        {verDetalle ? 'Ocultar detalle del plan' : 'Mostrar detalle del plan'}
      </button>
      {verDetalle && (
        <>
      {reportes.length > 0 && (
        <div className="reportes-zona">
          <b className="small">Reportes ciudadanos ({reportes.length}): inspeccionar</b>
          {reportes.map((x) => (
            <div key={x.id} className="reporte-item small">
              <span>
                <b>{TIPO_REPORTE_LABEL[x.tipo]}</b> · {new Date(x.fecha).toLocaleDateString('es-CO')}
                {x.texto && <span className="muted"> · {x.texto}</span>}
              </span>
              {onBorrarReporte && (
                <button className="close mini-x" onClick={() => onBorrarReporte(x.id)} aria-label="Borrar reporte">
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="grid3">
        <div>
          <b>{z.expuestos.toLocaleString('es-CO')}</b>
          <span>{unidad === 'manzanas' ? 'manzanas expuestas' : 'inmuebles expuestos'}</span>
        </div>
        <div>
          <b>{z.personasExpuestas.toLocaleString('es-CO')}</b>
          <span>personas expuestas</span>
        </div>
        <div>
          <b>{z.niveles.critico}</b>
          <span>{unidad === 'manzanas' ? 'críticas' : 'críticos'}</span>
        </div>
        <div>
          <b>{fmtCOP(z.costo)}</b>
          <span>costo estimado</span>
        </div>
        <div>
          <b>{z.reubicados.toLocaleString('es-CO')}</b>
          <span>hogares a reubicar</span>
        </div>
        <div>
          <b>{Math.round(z.eficiencia).toLocaleString('es-CO')}</b>
          <span>personas menos en riesgo por cada $1.000 M</span>
        </div>
      </div>
      {(z.vulnerablesCriticos.menores_5 + z.vulnerablesCriticos.adultos_mayores + z.vulnerablesCriticos.discapacidad > 0 || z.nuevas > 0) && (
        <div className="small">
          {z.niveles.critico > 0 && (
            <>
              En riesgo crítico: <b>{z.vulnerablesCriticos.menores_5}</b> menores de 5, <b>{z.vulnerablesCriticos.adultos_mayores}</b> adultos mayores y{' '}
              <b>{z.vulnerablesCriticos.discapacidad}</b> con discapacidad.{' '}
            </>
          )}
          {z.nuevas > 0 && `${plural(z.nuevas, 'construcción nueva', 'construcciones nuevas')} de 2026.`}
        </div>
      )}
      <div className="small">
        Grupos de inmuebles:{' '}
        {(Object.keys(z.grupos) as (keyof typeof z.grupos)[])
          .filter((m) => z.grupos[m])
          .map((m) => `${MEDIDA_LABEL[m].toLowerCase()} ${z.grupos[m]}`)
          .join(' · ')}
      </div>
      <div className="small muted">
        Factores medios: A {fmt2(z.A)} · Vf {fmt2(z.Vf)} · Vs {fmt2(z.Vs)} · informal {Math.round(z.informal * 100)}%
      </div>
      <div className="small muted">Riesgo antes · {fmt1(z.scoreMedio)}</div>
      <BarraNiveles niveles={z.niveles} total={z.n} />
      <div className="small muted">Riesgo si se ejecuta · {fmt1(z.enPlan ? z.scoreMedioDespues : z.scoreMedio)}</div>
      <BarraNiveles niveles={z.enPlan ? z.nivelesDespues : z.niveles} total={z.n} />
        </>
      )}
      {unidad === 'manzanas' && (
        <div className="notas-fuente">
          <div className="small eyebrow">De dónde sale</div>
          {z.fueraDeBarrio > 0 && z.fueraDeBarrio >= 0.1 * z.n && (
            <p className="small muted nota-fuente">
              {plural(z.fueraDeBarrio, 'manzana')} de {z.n} ({z.personasFueraDeBarrio.toLocaleString('es-CO')} personas) quedan fuera del polígono oficial del barrio (POT, U-17) y
              se asignaron al barrio más cercano. Puede ser una urbanización reciente que el mapa de barrios no incluye.
            </p>
          )}
          {(z.amenazaDominante === 'inundacion' || z.amenazaDominante === 'deslizamiento') && (
            <p className="small muted nota-fuente">
              Amenaza tomada del mapa oficial del POT de Barranquilla ({z.amenazaDominante === 'inundacion' ? 'U-11, inundación' : 'U-10, remoción en masa'}; Decreto 0893 de 2024).
            </p>
          )}
          {z.amenazaDominante === 'incendio' && (
            <p className="small muted nota-fuente">
              Barranquilla no publica un mapa oficial de amenaza por incendio. Este nivel es un indicador hecho con focos de calor satelitales
              (NASA FIRMS, 2001–2025) y la vegetación de ESA WorldCover. Un foco se ubica con ~375 m de precisión y puede ser una quema de lote o de basura.
            </p>
          )}
        </div>
      )}
      {publico ? (
        <p className="small hint">Consulta pública: se muestran solo cifras de la zona. El detalle por inmueble y por hogar es solo para funcionarios.</p>
      ) : !inmueble ? (
        <p className="small hint">Haz clic en un punto del mapa o en la lista de inmuebles para ver por qué tiene ese riesgo.</p>
      ) : null}
    </aside>
  )
}
