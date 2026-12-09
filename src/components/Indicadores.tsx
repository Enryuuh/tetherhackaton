import { NIVELES, NIVEL_COLOR, NIVEL_LABEL } from '../data/schema'
import type { ResultadoPlan } from '../model/prioritize'

interface Props {
  r: ResultadoPlan
  despues: boolean
  /** Con datos por hogar (sample del reto) se muestran las personas especialmente vulnerables */
  conHogares: boolean
}

const n = (x: number) => Math.round(x).toLocaleString('es-CO')

/** Indicadores y metas que pide el reto: inmuebles y personas por nivel, vulnerables en crítico y meta de reducción. */
export default function Indicadores({ r, despues, conHogares }: Props) {
  const t = r.totales
  const v = t.vulnerablesCriticos
  const vb = t.vulnerablesQueBajan
  return (
    <div className="indicadores">
      <table className="tabla-ind">
        <thead>
          <tr>
            <th>Nivel</th>
            <th>Inmuebles</th>
            <th>Personas</th>
            {despues && <th>Después</th>}
          </tr>
        </thead>
        <tbody>
          {[...NIVELES].reverse().map((k) => (
            <tr key={k}>
              <td>
                <i className="punto-nivel" style={{ background: NIVEL_COLOR[k] }} /> {NIVEL_LABEL[k]}
              </td>
              <td>{n(t.nivelesAntes[k])}</td>
              <td>{n(t.personasNivelAntes[k])}</td>
              {despues && (
                <td>
                  {n(t.nivelesDespues[k])} · {n(t.personasNivelDespues[k])} p.
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {conHogares && (
        <>
          <div className="small eyebrow">En riesgo crítico{despues ? ' · cuántos salen con el plan' : ''}</div>
          <div className="vuln-grid">
            <div>
              <b>{n(v.menores_5)}</b>
              <span>menores de 5 años</span>
              {despues && <em>−{n(vb.menores_5)}</em>}
            </div>
            <div>
              <b>{n(v.adultos_mayores)}</b>
              <span>adultos mayores</span>
              {despues && <em>−{n(vb.adultos_mayores)}</em>}
            </div>
            <div>
              <b>{n(v.discapacidad)}</b>
              <span>con discapacidad</span>
              {despues && <em>−{n(vb.discapacidad)}</em>}
            </div>
          </div>
        </>
      )}
      <p className="small meta">
        <b>Meta de reducción:</b>{' '}
        {despues
          ? `${n(t.criticosQueBajan)} de ${n(t.criticosAntes)} inmuebles críticos bajan de nivel y ${n(t.personasQueBajan)} de ${n(t.personasCriticasAntes)} personas salen del riesgo crítico.`
          : `con este presupuesto, ${n(t.criticosQueBajan)} de ${n(t.criticosAntes)} inmuebles críticos (${n(t.personasQueBajan)} personas) bajarían de nivel. Pulsa «Ejecutar plan» para verlo en el mapa.`}
      </p>
    </div>
  )
}
