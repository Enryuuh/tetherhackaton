import { MEDIDA_LABEL } from '../data/schema'
import { BENEFICIO_POR_PESO, TIPO_FUENTE_COLOR, TIPO_FUENTE_LABEL, type Financiamiento, type TipoFuente } from '../model/financiamiento'
import { fmtCOP } from './format'

const TIPOS: TipoFuente[] = ['publico', 'multilateral', 'beneficiarios', 'privado']

export default function QuienPaga({ f }: { f: Financiamiento }) {
  if (f.total <= 0) return null
  const pct = (x: number) => Math.round((x / f.total) * 100)
  return (
    <div className="quien-paga">
      <div className="row between">
        <b className="small">¿Quién paga?</b>
        <span className="small muted">{pct(f.porTipo.publico)}% sale del presupuesto público</span>
      </div>
      <div className="barra financiamiento" role="img" aria-label="Mezcla de financiamiento">
        {TIPOS.map((t) =>
          f.porTipo[t] > 0 ? (
            <div key={t} style={{ width: `${(f.porTipo[t] / f.total) * 100}%`, background: TIPO_FUENTE_COLOR[t] }} title={`${TIPO_FUENTE_LABEL[t]}: ${fmtCOP(f.porTipo[t])}`} />
          ) : null,
        )}
      </div>
      <div className="fin-leyenda">
        {TIPOS.filter((t) => f.porTipo[t] > 0).map((t) => (
          <span key={t}>
            <i style={{ background: TIPO_FUENTE_COLOR[t] }} />
            {TIPO_FUENTE_LABEL[t]} <b>{pct(f.porTipo[t])}%</b>
          </span>
        ))}
      </div>
      <div className="small">
        Pérdidas evitadas estimadas: <b className="ok">≈ {fmtCOP(f.perdidasEvitadas)}</b>{' '}
        <span className="muted">({BENEFICIO_POR_PESO} por cada $1 invertido, referencia internacional, no un estudio local)</span>
      </div>
      <details className="mas">
        <summary>Ver fuentes y supuestos</summary>
        <table className="fin-tabla">
          <tbody>
            {f.porFuente.map((x) => (
              <tr key={`${x.medida}-${x.fuente}`}>
                <td>
                  <i style={{ background: TIPO_FUENTE_COLOR[x.tipo] }} />
                  {x.fuente}
                  <small> · {MEDIDA_LABEL[x.medida].toLowerCase()}</small>
                </td>
                <td>{fmtCOP(x.monto)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">
          Mezcla propuesta por el equipo con precedentes reales: la valorización pagó arroyos en Barranquilla, y el BID y la FDN ya prestaron para drenaje.
          La relación de {BENEFICIO_POR_PESO}:1 es una referencia internacional (NIBS 2019; Banco Mundial, <i>Lifelines</i> 2019), no un estudio local. Además, la app
          mide el resultado (críticos que bajan de nivel), lo que permite pagar por resultados. Detalle en <code>docs/financiamiento.md</code>.
        </p>
      </details>
    </div>
  )
}
