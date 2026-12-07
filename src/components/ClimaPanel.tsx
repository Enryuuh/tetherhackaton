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
      titulo: `${MESES_LARGOS[modo.mes - 1][0].toUpperCase()}${MESES_LARGOS[modo.mes - 1].slice(1)} típico (promedio 2001–${d.fechas.at(-1)!.slice(0, 4)})`,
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

interface Props {
  d: Derivados | null
  clim: MesClima[]
  modo: ModoClima
  onModo: (m: ModoClima) => void
  resultado: ResultadoClima
}

export default function ClimaPanel({ d, clim, modo, onModo, resultado }: Props) {
  if (!d) {
    return (
      <div className="ctl">
        <span>Escenario climático</span>
        <span className="small muted">Sin serie de NASA POWER. Ejecuta <code>node scripts/clima_nasa_power.mjs</code>.</span>
      </div>
    )
  }
  const maxLluvia = Math.max(...clim.map((m) => m.lluvia), 1)
  const ultimo = d.fechas.at(-1)!
  const peorDia = () => {
    let k = 0
    for (let i = 0; i < d.lluvia3.length; i++) if (d.lluvia3[i] > d.lluvia3[k]) k = i
    return d.fechas[k]
  }
  const peorSequia = () => {
    let k = 0
    for (let i = 0; i < d.diasSecos.length; i++) if (escenarioEn(d, i).indice.incendio > escenarioEn(d, k).indice.incendio) k = i
    return d.fechas[k]
  }

  return (
    <div className="ctl clima">
      <span className="row between">
        <span>Escenario climático</span>
        <span className="small muted">NASA POWER</span>
      </span>

      <div className="meses" role="group" aria-label="Lluvia promedio por mes">
        {clim.map((m) => {
          const sel = modo.tipo === 'mes' && modo.mes === m.mes
          return (
            <button
              key={m.mes}
              className={`mes ${sel ? 'sel' : ''}`}
              onClick={() => onModo(sel ? { tipo: 'base' } : { tipo: 'mes', mes: m.mes })}
              title={`${MESES_LARGOS[m.mes - 1]}: ${Math.round(m.lluvia)} mm de lluvia promedio`}
            >
              <span className="barra-mes" style={{ height: `${Math.max(4, (m.lluvia / maxLluvia) * 100)}%` }} />
              <span className="mes-l">{MESES[m.mes - 1]}</span>
            </button>
          )
        })}
      </div>

      <div className="row gap wrap">
        <button className={`pill ${modo.tipo === 'base' ? 'on' : ''}`} onClick={() => onModo({ tipo: 'base' })}>
          Sin clima
        </button>
        <button className="pill" onClick={() => onModo({ tipo: 'fecha', fecha: peorDia() })} title="Mayor lluvia de 3 días registrada">
          Peor aguacero
        </button>
        <button className="pill" onClick={() => onModo({ tipo: 'fecha', fecha: peorSequia() })} title="Mayor índice de incendio registrado">
          Peor sequía
        </button>
        <button className="pill" onClick={() => onModo({ tipo: 'fecha', fecha: ultimo })} title="Último dato disponible">
          Más reciente
        </button>
      </div>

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

      {resultado.mult && (
        <div className="clima-card">
          <b className="small">{resultado.titulo}</b>
          {AMENAZAS_CLIMA.map((a) => {
            const m = resultado.mult![a]
            const clase = m > 1.05 ? 'sube' : m < 0.95 ? 'baja' : ''
            return (
              <div key={a} className="clima-fila" title={resultado.detalle[a]}>
                <span>{AMENAZA_LABEL[a]}</span>
                <span className={`mult ${clase}`}>×{m.toFixed(2)}</span>
                <span className="small muted clima-det">{resultado.detalle[a]}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

