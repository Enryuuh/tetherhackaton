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
import { AÑOS_PROYECCION, añoActual, proyeccionDe, proyectarAño, type Proyeccion } from '../model/proyeccion'

export type ModoClima = { tipo: 'base' } | { tipo: 'mes'; mes: number } | { tipo: 'fecha'; fecha: string } | { tipo: 'proyeccion'; año: number }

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
  if (modo.tipo === 'proyeccion') {
    const p = proyeccionDe(d)
    const a = proyectarAño(p, modo.año)
    const v = a.valores
    const rango = (k: AmenazaClima) => `entre ×${a.multMin[k].toFixed(2)} y ×${a.multMax[k].toFixed(2)}`.replace(/\./g, ',')
    return {
      mult: a.mult,
      titulo: `Proyección ${modo.año} (tendencia 2001–${añoActual(p)})`,
      detalle: {
        inundacion: `Mayor aguacero de 3 días esperado: ${Math.round(v.maxLluvia3.valor)} mm (${rango('inundacion')})`,
        deslizamiento: `Mayor lluvia de 30 días esperada: ${Math.round(v.maxLluvia30.valor)} mm (${rango('deslizamiento')})`,
        incendio: `Racha seca más larga esperada: ${Math.round(v.rachaSecaMax.valor)} días (${rango('incendio')})`,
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

      <Proyecciones d={d} modo={modo} onModo={onModo} />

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

const fmtDec = (x: number, dec = 0) => `${x > 0 ? '+' : ''}${x.toLocaleString('es-CO', { maximumFractionDigits: dec, minimumFractionDigits: dec })}`

/** Proyección a años futuros: botones por año, gráfica de la tendencia y tabla de indicadores. */
function Proyecciones({ d, modo, onModo }: { d: Derivados; modo: ModoClima; onModo: (m: ModoClima) => void }) {
  const p = proyeccionDe(d)
  const hoy = añoActual(p)
  const sel = modo.tipo === 'proyeccion' ? modo.año : null
  const t = p.tendencias
  const filas: { k: keyof Proyeccion['tendencias']; label: string; unidad: string; dec?: number }[] = [
    { k: 'maxLluvia3', label: 'Mayor aguacero de 3 días', unidad: 'mm' },
    { k: 'maxLluvia30', label: 'Mayor lluvia de 30 días', unidad: 'mm' },
    { k: 'lluviaAnual', label: 'Lluvia anual', unidad: 'mm' },
    { k: 'rachaSecaMax', label: 'Racha seca más larga', unidad: 'días' },
    { k: 'tmaxMedia', label: 'Temperatura máxima media', unidad: '°C', dec: 1 },
  ]
  const proy = sel ? proyectarAño(p, sel) : null
  return (
    <details className="mas proyeccion" open={sel != null}>
      <summary>Proyección a años futuros (tendencia {p.años[0]?.año}–{hoy})</summary>
      <div className="seg" role="group" aria-label="Año proyectado">
        {AÑOS_PROYECCION.map((a) => (
          <button key={a} className={sel === a ? 'on' : ''} onClick={() => onModo(sel === a ? { tipo: 'base' } : { tipo: 'proyeccion', año: a })}>
            {a}
          </button>
        ))}
      </div>
      <GraficaTendencia p={p} hasta={sel ?? AÑOS_PROYECCION.at(-1)!} />
      <table className="tabla-proy">
        <thead>
          <tr>
            <th>Indicador</th>
            <th title="Cambio por década (Theil–Sen)">Por década</th>
            <th>{sel ? `En ${sel}` : 'Hoy'}</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const tt = t[f.k]
            const actual = p.años.length ? tt.centro + tt.pendiente * (hoy - tt.añoCentral) : 0
            const v = proy ? proy.valores[f.k] : null
            return (
              <tr key={f.k}>
                <td>{f.label}</td>
                <td className={tt.significativa ? 'sig' : 'nosig'} title={tt.significativa ? 'Tendencia significativa (Mann–Kendall, 90 %)' : 'No significativa: puede ser variabilidad natural'}>
                  {fmtDec(tt.pendiente * 10, f.dec ?? 0)} {f.unidad}
                  {tt.significativa ? ' ●' : ''}
                </td>
                <td title={v ? `Rango: ${v.min.toFixed(f.dec ?? 0)}–${v.max.toFixed(f.dec ?? 0)} ${f.unidad}` : undefined}>
                  {(v ? v.valor : actual).toLocaleString('es-CO', { maximumFractionDigits: f.dec ?? 0 })} {f.unidad}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="small muted">
        ● tendencia significativa (Mann–Kendall, 90 %). Theil–Sen sobre {p.años.length} años de NASA POWER: resiste años extremos de El Niño y La Niña. Es una
        extrapolación estadística de la historia, no un escenario climático oficial (IDEAM / IPCC); se recalcula sola cuando llega un año nuevo.
      </p>
    </details>
  )
}

/** Barras: mayor aguacero de 3 días de cada año. Línea: tendencia Theil–Sen extendida al año elegido, con su banda de confianza. */
function GraficaTendencia({ p, hasta }: { p: Proyeccion; hasta: number }) {
  const t = p.tendencias.maxLluvia3
  const años = p.años
  if (años.length < 3) return null
  const x0 = años[0].año
  const W = 300
  const H = 86
  const pad = { l: 26, r: 6, t: 6, b: 16 }
  const en = (a: number, pend = t.pendiente) => t.centro + pend * (a - t.añoCentral)
  const maxY = Math.max(...años.map((a) => a.maxLluvia3), en(hasta, t.pendienteMax), 1) * 1.05
  const X = (a: number) => pad.l + ((a - x0) / (hasta - x0)) * (W - pad.l - pad.r)
  const Y = (v: number) => pad.t + (1 - Math.max(0, v) / maxY) * (H - pad.t - pad.b)
  const ancho = Math.max(1.5, ((W - pad.l - pad.r) / (hasta - x0 + 1)) * 0.7)
  const hoy = años.at(-1)!.año
  const banda = `M${X(hoy)},${Y(en(hoy, t.pendienteMax))} L${X(hasta)},${Y(en(hasta, t.pendienteMax))} L${X(hasta)},${Y(en(hasta, t.pendienteMin))} L${X(hoy)},${Y(en(hoy, t.pendienteMin))} Z`
  return (
    <svg className="graf-proy" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Mayor aguacero de 3 días por año, ${x0}–${hoy}, con tendencia proyectada a ${hasta}`}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={pad.l} x2={W - pad.r} y1={Y(maxY * f)} y2={Y(maxY * f)} className="graf-guia" />
          <text x={pad.l - 3} y={Y(maxY * f) + 3} className="graf-txt" textAnchor="end">
            {Math.round(maxY * f)}
          </text>
        </g>
      ))}
      {años.map((a) => (
        <rect key={a.año} x={X(a.año) - ancho / 2} y={Y(a.maxLluvia3)} width={ancho} height={Y(0) - Y(a.maxLluvia3)} className="graf-barra">
          <title>{`${a.año}: ${Math.round(a.maxLluvia3)} mm en 3 días`}</title>
        </rect>
      ))}
      <path d={banda} className="graf-banda" />
      <line x1={X(x0)} y1={Y(en(x0))} x2={X(hoy)} y2={Y(en(hoy))} className="graf-tend" />
      <line x1={X(hoy)} y1={Y(en(hoy))} x2={X(hasta)} y2={Y(en(hasta))} className="graf-tend proy" />
      <circle cx={X(hasta)} cy={Y(en(hasta))} r={3} className="graf-punto" />
      <text x={X(x0)} y={H - 3} className="graf-txt">{x0}</text>
      <text x={X(hoy)} y={H - 3} className="graf-txt" textAnchor="middle">{hoy}</text>
      <text x={W - pad.r} y={H - 3} className="graf-txt" textAnchor="end">{hasta}</text>
    </svg>
  )
}
