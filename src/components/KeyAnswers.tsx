import { useEffect, useRef, useState } from 'react'
import { AMENAZA_LABEL, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_COLOR, NIVELES, NIVEL_LABEL, type Nivel } from '../data/schema'
import { soloMonitoreo, type ResultadoPlan, type Zona } from '../model/prioritize'
import { fmtCOP } from './format'
import { plural } from './plural'

function useAnimado(valor: number, ms = 700) {
  const [v, setV] = useState(valor)
  const desde = useRef(valor)
  useEffect(() => {
    const ini = performance.now()
    const a = desde.current
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - ini) / ms)
      const e = 1 - Math.pow(1 - p, 3)
      setV(a + (valor - a) * e)
      if (p < 1) raf = requestAnimationFrame(tick)
      else desde.current = valor
    }
    raf = requestAnimationFrame(tick)
    return () => {
      desde.current = valor
      cancelAnimationFrame(raf)
    }
  }, [valor, ms])
  return v
}

export function BarraNiveles({ niveles, total }: { niveles: Record<Nivel, number>; total: number }) {
  return (
    <div className="barra">
      {NIVELES.map((n) =>
        niveles[n] ? (
          <div
            key={n}
            style={{ width: `${(niveles[n] / total) * 100}%`, background: NIVEL_COLOR[n] }}
            title={`${NIVEL_LABEL[n]}: ${niveles[n]}`}
          />
        ) : null,
      )}
    </div>
  )
}

interface Props {
  r: ResultadoPlan
  despues: boolean
  /** 'manzanas' con datos reales agregados, 'inmuebles' con datos por predio */
  unidad?: string
  onZona: (b: string) => void
}

export default function KeyAnswers({ r, despues, unidad = 'inmuebles', onZona }: Props) {
  const t = r.totales
  const bajan = useAnimado(despues ? t.criticosQueBajan : 0)
  // La prioridad no depende del presupuesto: siempre las 3 primeras, marcando las que no alcanzan
  const top: Zona[] = [...r.zonas].sort((a, b) => a.orden - b.orden).slice(0, 3)
  const reduccion = t.personasRiesgoAntes > 0 ? 1 - t.personasRiesgoDespues / t.personasRiesgoAntes : 0
  const red = useAnimado(despues ? reduccion * 100 : 0)

  return (
    <div className="answers">
      <details className="card q desplegable" open>
        <summary className="eyebrow summary-toggle"><span className="qn">1</span> ¿Qué zonas atiendo primero, con qué medida y por qué?</summary>
        <div className="eyebrow"><span className="qn">1</span> ¿Qué zonas atiendo primero, con qué medida y por qué?</div>
        {top.length === 0 ? (
          <p className="muted">No hay zonas expuestas a la amenaza seleccionada.</p>
        ) : (
          <ol className="top">
            {top.map((z) => (
              <li
                key={z.barrio}
                onClick={() => onZona(z.barrio)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onZona(z.barrio)
                  }
                }}
              >
                <span className="orden">{z.orden}</span>
                <div>
                  <div className="top-title">
                    <b>{z.barrio}</b>
                    <span className="chip" style={{ background: MEDIDA_COLOR[z.medida] }}>
                      {MEDIDA_LABEL[z.medida]}
                    </span>
                    <span className="muted small">{AMENAZA_LABEL[z.amenazaDominante]}</span>
                    {soloMonitoreo(z) ? <span className="tag">Monitoreo sin costo</span> : !z.enPlan && <span className="tag">Sin presupuesto</span>}
                  </div>
                  <div className="small muted clamp2">
                    {/* El «por qué» empieza con la cifra que fija el orden: personas expuestas y casos críticos */}
                    <b className="cifra">
                      {plural(z.personasExpuestas, 'persona expuesta', 'personas expuestas')}
                      {z.niveles.critico > 0 &&
                        `, ${unidad === 'manzanas' ? plural(z.niveles.critico, 'manzana crítica', 'manzanas críticas') : plural(z.niveles.critico, 'crítico', 'críticos')}`}
                      .
                    </b>{' '}
                    {z.razon}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </details>
      <details className="card q desplegable">
        <summary className="eyebrow summary-toggle"><span className="qn">2</span> <span>¿Cuántos inmuebles críticos bajarían de nivel?{unidad === "manzanas" && <span className="eyebrow-nota" title="El censo DANE publica viviendas y personas por manzana, no por inmueble: cada punto del mapa es una manzana con todas sus viviendas."> · contados por manzana del censo</span>}</span></summary>
        <div className="eyebrow"><span className="qn">2</span> <span>¿Cuántos inmuebles críticos bajarían de nivel?{unidad === 'manzanas' && <span className="eyebrow-nota" title="El censo DANE publica viviendas y personas por manzana, no por inmueble: cada punto del mapa es una manzana con todas sus viviendas."> · contados por manzana del censo</span>}</span></div>
        <div className="big-row">
          {/* Regla de nivel (como las de los arroyos): el agua marca las críticas que quedan y baja con el plan */}
          <div className="regla" role="img" aria-label={`Quedan ${Math.round(t.criticosAntes - bajan)} de ${t.criticosAntes} críticas`}>
            <div className="regla-agua" style={{ height: `${t.criticosAntes ? ((t.criticosAntes - bajan) / t.criticosAntes) * 100 : 0}%` }} />
          </div>
          <div className="big">
            <span className={`num ${!despues && Math.round(bajan) === 0 ? 'pendiente' : ''}`}>{!despues && Math.round(bajan) === 0 ? '¿?' : Math.round(bajan)}</span>
            <span className="de">
              de {t.criticosAntes} {unidad === 'manzanas' ? 'manzanas críticas' : 'inmuebles críticos'}
              {unidad === 'manzanas' && (
                <small>
                  {despues ? `${t.personasQueBajan.toLocaleString('es-CO')} de ` : ''}
                  {t.personasCriticasAntes.toLocaleString('es-CO')} personas
                </small>
              )}
            </span>
          </div>
          <div className="kpis">
            <div>
              <b>{t.zonasEnPlan}</b> zonas en el plan
            </div>
            <div>
              <b>{fmtCOP(t.costoPlan)}</b> inversión estimada
            </div>
            <div>
              <b>{despues ? `−${Math.round(red)}%` : '—'}</b> personas en riesgo
            </div>
          </div>
        </div>
        <div className="small muted">Antes</div>
        <BarraNiveles niveles={t.nivelesAntes} total={t.inmuebles} />
        <div className="small muted">Después del plan{!despues && ' · sin ejecutar'}</div>
        <div className={despues ? undefined : 'barra-sin-ejecutar'}>
          <BarraNiveles niveles={despues ? t.nivelesDespues : t.nivelesAntes} total={t.inmuebles} />
        </div>
        {!despues && <div className="small hint">Pulsa «Ejecutar plan» para ver el resultado</div>}
      </details>
    </div>
  )
}
