import { useState } from 'react'
import { AMENAZA_LABEL } from '../data/schema'
import type { Alerta } from '../model/alertas'
import { UMBRAL_NARANJA } from '../model/alertas'
import type { AmenazaClima } from '../model/clima'

interface Props {
  alertas: Alerta[]
  climaActivo: boolean
  titulo: string
  detalle: Partial<Record<AmenazaClima, string>>
  /** Para la demo: pone el escenario del peor aguacero registrado */
  onSimular?: () => void
  onZona: (barrio: string) => void
  onCerrar: () => void
}

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button
      className="btn"
      onClick={() =>
        navigator.clipboard?.writeText(texto).then(
          () => (setOk(true), setTimeout(() => setOk(false), 1500)),
          () => undefined,
        )
      }
    >
      {ok ? '✓ Copiado' : '⧉ Copiar mensaje'}
    </button>
  )
}

export default function AlertasPanel({ alertas, climaActivo, titulo, detalle, onSimular, onZona, onCerrar }: Props) {
  return (
    <aside className="panel card alertas">
      <button className="close" onClick={onCerrar} aria-label="Cerrar">
        ×
      </button>
      <div className="eyebrow">Alertas tempranas · prototipo</div>
      <h2>¿A quién avisar?</h2>

      {!climaActivo ? (
        <>
          <p className="small muted">
            Las alertas se activan cuando el clima (NASA POWER) está por encima de lo normal: lluvia para inundación y deslizamiento, sequía y calor para
            incendio. Elige una temporada o una fecha en el paso 1.
          </p>
          {onSimular && (
            <button className="run" onClick={onSimular}>
              Simular el peor aguacero registrado
            </button>
          )}
        </>
      ) : alertas.length === 0 ? (
        <p className="small">
          <b>{titulo}:</b> ninguna amenaza sube más de {Math.round((UMBRAL_NARANJA - 1) * 100)} % sobre lo normal. No hay alerta.
        </p>
      ) : (
        <>
          <p className="small muted">{titulo}</p>
          {alertas.map((a) => (
            <section key={a.amenaza} className={`alerta ${a.nivel}`}>
              <div className="row between">
                <b>
                  Alerta {a.nivel} · {AMENAZA_LABEL[a.amenaza]}
                </b>
                <span className="mult sube" title="Cuánto sube la amenaza frente a un año normal, según el clima de esa fecha (NASA POWER)">amenaza +{Math.round((a.mult - 1) * 100)} %</span>
              </div>
              {detalle[a.amenaza] && <div className="small muted">{detalle[a.amenaza]}</div>}
              <div className="alerta-kpi">
                <span>
                  <b>{a.personas.toLocaleString('es-CO')}</b> personas
                </span>
                <span>
                  <b>{a.barrios.length}</b> barrios
                </span>
              </div>
              <ol className="alerta-barrios">
                {a.barrios.slice(0, 8).map((b) => (
                  <li key={b.barrio} onClick={() => onZona(b.barrio)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onZona(b.barrio)}>
                    <span>{b.barrio}</span>
                    <span className="small muted">
                      {b.criticos ? `${b.criticos} crít. · ` : ''}
                      {b.personas.toLocaleString('es-CO')} pers.
                    </span>
                  </li>
                ))}
              </ol>
              <textarea className="mensaje" readOnly value={a.mensaje} rows={6} aria-label="Mensaje de alerta" />
              <Copiar texto={a.mensaje} />
            </section>
          ))}
          <p className="small muted">
            Prototipo: no envía mensajes. Prepara a quién avisar y el texto para WhatsApp, SMS o perifoneo. Se avisa a los barrios con inmuebles en riesgo alto
            o crítico para esa amenaza.
          </p>
        </>
      )}
    </aside>
  )
}
