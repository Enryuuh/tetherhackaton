import { useEffect, useRef, useState } from 'react'
import { NIVEL_COLOR, NIVELES, NIVEL_LABEL, type Nivel } from '../data/schema'
import type { ResultadoPlan } from '../model/prioritize'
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

/** Resumen compacto: 3 KPIs legibles + panel explícito de «Qué mejoró» al ejecutar el plan. */
export default function KeyAnswers({ r, despues }: Props) {
  const t = r.totales
  const bajan = useAnimado(despues ? t.criticosQueBajan : 0)
  const reduccion = t.personasRiesgoAntes > 0 ? Math.round((1 - t.personasRiesgoDespues / t.personasRiesgoAntes) * 100) : 0
  const vc = t.vulnerablesCriticos
  const vb = t.vulnerablesQueBajan
  const hayVuln = vb.menores_5 + vb.adultos_mayores + vb.discapacidad > 0

  return (
    <div className={`resumen-compacto card ${despues ? 'plan-activo' : ''}`}>
      <div className="kpi-strip">
        <div className="kpi-box" title="Inmuebles críticos que bajan de nivel con este presupuesto">
          <span className="kpi-lbl">Críticos</span>
          <b className={`kpi-val ${despues ? 'ok' : ''}`}>
            {despues ? Math.round(bajan) : t.criticosQueBajan}
            <small>/{t.criticosAntes}</small>
          </b>
        </div>
        <div className="kpi-box" title="Zonas cubiertas con el presupuesto actual">
          <span className="kpi-lbl">Zonas</span>
          <b className="kpi-val">
            {t.zonasEnPlan}
            <small>/{r.zonas.length}</small>
          </b>
        </div>
        <div className="kpi-box" title="Inversión estimada del plan">
          <span className="kpi-lbl">Inversión</span>
          <b className="kpi-val kpi-dinero">{fmtCOP(t.costoPlan)}</b>
        </div>
      </div>

      {despues ? (
        <div className="impacto-plan">
          <div className="row between">
            <b className="small impacto-titulo">✓ Qué mejoró al ejecutar el plan</b>
            <span className="tag ok">−{reduccion}% riesgo</span>
          </div>

          <div className="impacto-linea">
            <span>
              Críticos <b>{t.criticosAntes} → <span className="ok-txt">{t.criticosDespues}</span></b>
            </span>
            <span>
              Personas críticas{' '}
              <b>
                {t.personasCriticasAntes.toLocaleString('es-CO')} → <span className="ok-txt">{(t.personasCriticasAntes - t.personasQueBajan).toLocaleString('es-CO')}</span>
              </b>
            </span>
          </div>

          {hayVuln && (
            <div className="small impacto-vuln">
              Salen de crítico: <b>{vb.menores_5}</b>/{vc.menores_5} niños &lt;5 · <b>{vb.adultos_mayores}</b>/{vc.adultos_mayores} mayores · <b>{vb.discapacidad}</b>/{vc.discapacidad} con discapacidad
            </div>
          )}

          <div className="barra-wrap barras-mini">
            <span className="small muted">Antes</span>
            <BarraNiveles niveles={t.nivelesAntes} total={t.inmuebles} />
            <span className="small muted">Después</span>
            <BarraNiveles niveles={t.nivelesDespues} total={t.inmuebles} />
          </div>
        </div>
      ) : (
        <div className="barra-wrap">
          <div className="row between small muted">
            <span>Distribución actual de riesgo</span>
            <span>
              <b>{t.criticosAntes}</b> crít. · <b>{t.nivelesAntes.alto}</b> altos
            </span>
          </div>
          <BarraNiveles niveles={t.nivelesAntes} total={t.inmuebles} />
        </div>
      )}
    </div>
  )
}
