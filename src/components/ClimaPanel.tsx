import { AMENAZA_LABEL } from '../data/schema'
import {
  escenarioEn,
  fechaLegible,
  indiceDeFecha,
  type AmenazaClima,
  type Derivados,
  type MesClima,
  type Multiplicadores,
} from '../model/clima'

export type ModoClima = { tipo: 'base' } | { tipo: 'mes'; mes: number } | { tipo: 'fecha'; fecha: string }

const MESES = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const AMENAZAS_CLIMA: AmenazaClima[] = ['inundacion', 'deslizamiento', 'incendio']

const aISO = (f: string) => `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6, 8)}`
const deISO = (s: string) => s.replace(/-/g, '')
const mayus = (s: string) => s[0].toUpperCase() + s.slice(1)

export interface ResultadoClima {
  mult: Multiplicadores | undefined
  titulo: string
  detalle: Partial<Record<AmenazaClima, string>>
}

/** Traduce el modo elegido a multiplicadores y textos. */
export function resolverClima(d: Derivados | null, clim: MesClima[], modo: ModoClima): ResultadoClima {
  if (!d || modo.tipo === 'base') return { mult: undefined, titulo: 'Sin ajuste climático', detalle: {} }
  if (modo.tipo === 'mes') {
    const m = clim[modo.mes - 1]
    return {
      mult: m.mult,
      titulo: `${mayus(MESES_LARGOS[modo.mes - 1])} típico (promedio 2001–${d.fechas.at(-1)!.slice(0, 4)})`,
      detalle: {
        inundacion: `Lluvia promedio del mes: ${Math.round(m.lluvia)} mm`,
        deslizamiento: `Lluvia promedio del mes: ${Math.round(m.lluvia)} mm`,
        incendio: `Máxima promedio: ${m.tmax.toFixed(1)} °C`,
      },
    }
  }
  const e = escenarioEn(d, indiceDeFecha(d, modo.fecha))
  return { mult: e.mult, titulo: `Clima del ${fechaLegible(e.fecha)}`, detalle: e.explicacion }
}

/** Mes más lluvioso y mes más seco de la climatología (para los atajos de temporada). */
export function mesesExtremos(clim: MesClima[]) {
  if (!clim.length) return { lluvioso: 10, seco: 2 }
  let lluvioso = clim[0]
  let seco = clim[0]
  for (const m of clim) {
    if (m.lluvia > lluvioso.lluvia) lluvioso = m
    if (m.lluvia < seco.lluvia) seco = m
  }
  return { lluvioso: lluvioso.mes, seco: seco.mes }
}

/** Fecha (AAAAMMDD) con la mayor lluvia de 3 días registrada. */
export function peorAguacero(d: Derivados): string {
  let k = 0
  for (let i = 0; i < d.lluvia3.length; i++) if (d.lluvia3[i] > d.lluvia3[k]) k = i
  return d.fechas[k]
}

interface Props {
  d: Derivados | null
  clim: MesClima[]
  modo: ModoClima
  onModo: (m: ModoClima) => void
  resultado: ResultadoClima
}

export default function ClimaPanel({ d, clim, modo, onModo, resultado }: Props) {
  if (!d) {
    return <span className="small muted">Sin serie de NASA POWER: el riesgo se calcula sin ajuste climático.</span>
  }
  const maxLluvia = Math.max(...clim.map((m) => m.lluvia), 1)
  const ultimo = d.fechas.at(-1)!
  const { lluvioso, seco } = mesesExtremos(clim)
  const peorDia = () => peorAguacero(d)
  const es = (m: ModoClima) => JSON.stringify(m) === JSON.stringify(modo)
  const atajos: { label: string; sub: string; modo: ModoClima }[] = [
    { label: 'Año normal', sub: 'sin ajuste', modo: { tipo: 'base' } },
    { label: 'Lluvias', sub: `${MESES_LARGOS[lluvioso - 1]} típico`, modo: { tipo: 'mes', mes: lluvioso } },
    { label: 'Sequía', sub: `${MESES_LARGOS[seco - 1]} típico`, modo: { tipo: 'mes', mes: seco } },
  ]
  const otro = !atajos.some((a) => es(a.modo))

  return (
    <div className="clima">
      <div className="seg" role="group" aria-label="Temporada">
        {atajos.map((a) => (
          <button key={a.label} className={es(a.modo) ? 'on' : ''} onClick={() => onModo(a.modo)}>
            {a.label}
            <small>{a.sub}</small>
          </button>
        ))}
      </div>

      <details className="mas" open={otro}>
        <summary>Elegir otro mes o una fecha real</summary>
        <div className="meses" role="group" aria-label="Lluvia promedio por mes">
          {clim.map((m) => {
            const sel = modo.tipo === 'mes' && modo.mes === m.mes
            return (
              <button
                key={m.mes}
                className={`mes ${sel ? 'sel' : ''}`}
                onClick={() => onModo(sel ? { tipo: 'base' } : { tipo: 'mes', mes: m.mes })}
                title={`${mayus(MESES_LARGOS[m.mes - 1])}: ${Math.round(m.lluvia)} mm de lluvia promedio`}
              >
                <span className="barra-mes" style={{ height: `${Math.max(4, (m.lluvia / maxLluvia) * 100)}%` }} />
                <span className="mes-l">{MESES[m.mes - 1]}</span>
              </button>
            )
          })}
        </div>
        <div className="small muted">Barras: lluvia promedio de cada mes (NASA POWER, 2001–{ultimo.slice(0, 4)}).</div>
        <div className="row gap wrap">
          <label className="row gap small">
            Fecha
            <input
              type="date"
              className="fecha"
              min={aISO(d.fechas[0])}
              max={aISO(ultimo)}
              value={modo.tipo === 'fecha' ? aISO(modo.fecha) : ''}
              onChange={(e) => e.target.value && onModo({ tipo: 'fecha', fecha: deISO(e.target.value) })}
            />
          </label>
          <button className="pill" onClick={() => onModo({ tipo: 'fecha', fecha: peorDia() })} title="Mayor lluvia de 3 días registrada">
            Peor aguacero
          </button>
          <button className="pill" onClick={() => onModo({ tipo: 'fecha', fecha: ultimo })} title="Último dato disponible">
            Más reciente
          </button>
        </div>
      </details>

      {resultado.mult && (
        <div className="clima-card">
          <b className="small">{resultado.titulo}: la amenaza se multiplica por</b>
          {AMENAZAS_CLIMA.map((a) => {
            const m = resultado.mult![a]
            const clase = m > 1.05 ? 'sube' : m < 0.95 ? 'baja' : ''
            return (
              <div key={a} className="clima-fila" title={resultado.detalle[a]}>
                <span>{AMENAZA_LABEL[a]}</span>
                <span className={`mult ${clase}`}>×{m.toFixed(2).replace('.', ',')}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
