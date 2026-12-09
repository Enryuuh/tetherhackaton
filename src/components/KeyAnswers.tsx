import { useEffect, useRef, useState } from 'react'
import { MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_COLOR, NIVELES, NIVEL_LABEL, type Nivel } from '../data/schema'
import type { ResultadoPlan, Zona } from '../model/prioritize'
import { fmtCOP } from './format'

function useAnimado(valor: number, ms = 600) {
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
  unidad?: string
  onZona: (b: string) => void
}

/** Resumen compacto de las dos preguntas clave: KPIs de impacto y Top 3 zonas prioritarias. */
export default function KeyAnswers({ r, despues, unidad = 'inmuebles', onZona }: Props) {
  const t = r.totales
  const bajan = useAnimado(despues ? t.criticosQueBajan : 0)
  const top: Zona[] = [...r.zonas].sort((a, b) => a.orden - b.orden).slice(0, 3)
  const reduccion = t.personasRiesgoAntes > 0 ? Math.round((1 - t.personasRiesgoDespues / t.personasRiesgoAntes) * 100) : 0

  return (
    <div className="resumen-compacto card">
      <div className="kpi-strip">
        <div className="kpi-box">
          <span className="kpi-lbl">Críticos que bajan</span>
          <b className={`kpi-val ${despues ? 'ok' : ''}`}>
            {despues ? Math.round(bajan) : t.criticosQueBajan}
            <small> / {t.criticosAntes}</small>
          </b>
          <span className="kpi-sub">{despues ? `−${reduccion}% riesgo` : `${unidad} con este presupuesto`}</span>
        </div>
        <div className="kpi-box">
          <span className="kpi-lbl">Zonas en plan</span>
          <b className="kpi-val">{t.zonasEnPlan}</b>
          <span className="kpi-sub">de {r.zonas.length} zonas</span>
        </div>
        <div className="kpi-box">
          <span className="kpi-lbl">Inversión</span>
          <b className="kpi-val">{fmtCOP(t.costoPlan)}</b>
          <span className="kpi-sub">{despues ? 'plan ejecutado' : 'estimada'}</span>
        </div>
      </div>

      {top.length > 0 && (
        <div className="top-compacto">
          <div className="small muted">Prioridad inmediata (Top 3)</div>
          <ol className="top-mini">
            {top.map((z) => (
              <li
                key={z.barrio}
                onClick={() => onZona(z.barrio)}
                tabIndex={0}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onZona(z.barrio))}
              >
                <span className="orden">#{z.orden}</span>
                <span className="top-mini-nombre">{z.barrio}</span>
                <span className="chip" style={{ background: MEDIDA_COLOR[z.medida] }}>
                  {MEDIDA_LABEL[z.medida]}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
