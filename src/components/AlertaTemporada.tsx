import { useMemo, useState } from 'react'
import { AMENAZA_LABEL } from '../data/schema'
import type { InmuebleEvaluado, Zona } from '../model/prioritize'
import { alertasTemporada, MESES, temporadaDe } from '../model/temporadas'
import { COLOR_AMENAZA, Icono } from './iconos'

interface Props {
  zonas: Zona[]
  inmuebles: InmuebleEvaluado[]
  onZona: (clave: string) => void
}

/** Alertas por temporada: cada mes, qué zonas avisar y con qué mensaje. Envío simulado a hogares que autorizaron. */
export default function AlertaTemporada({ zonas, inmuebles, onZona }: Props) {
  const [mes, setMes] = useState(new Date().getMonth() + 1)
  const [enviado, setEnviado] = useState<number | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const alertas = useMemo(() => alertasTemporada(zonas, inmuebles, mes), [zonas, inmuebles, mes])
  const t = temporadaDe(mes)
  const total = alertas.reduce((s, a) => s + a.hogaresNotificables, 0)
  return (
    <div className="temporada">
      <div className="temp-cab">
        <select value={mes} onChange={(e) => (setMes(+e.target.value), setEnviado(null))} aria-label="Mes">
          {MESES.map((m, k) => (
            <option key={m} value={k + 1}>
              {m[0].toUpperCase() + m.slice(1)}
            </option>
          ))}
        </select>
        <span className="small muted">{t.nombre}</span>
      </div>
      {alertas.length === 0 ? (
        <p className="small muted">Ninguna zona necesita aviso este mes.</p>
      ) : (
        <ul className="temp-lista">
          {alertas.map((a) => (
            <li key={a.zona}>
              <button className="temp-fila" onClick={() => setAbierta(abierta === a.zona ? null : a.zona)} aria-expanded={abierta === a.zona}>
                <span className={`temp-nivel ${a.nivel}`} aria-label={`Alerta ${a.nivel}`} />
                <Icono n={a.amenaza} size={14} color={COLOR_AMENAZA[a.amenaza]} />
                <span className="temp-zona">{a.zona}</span>
                <span className="small muted">{a.hogaresNotificables} hogares</span>
              </button>
              {abierta === a.zona && (
                <div className="temp-msg">
                  <p>{a.mensaje}</p>
                  <div className="row between small muted">
                    <span>{AMENAZA_LABEL[a.amenaza]} · {a.personas.toLocaleString('es-CO')} personas</span>
                    <button className="link" onClick={() => onZona(a.zona)}>
                      Ver zona
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {alertas.length > 0 &&
        (enviado != null ? (
          <p className="small temp-ok">
            ✓ Simulación: {enviado.toLocaleString('es-CO')} mensajes en cola para {alertas.length} zonas. No sale ningún mensaje real; solo hogares que autorizaron (Ley 1581).
          </p>
        ) : (
          <button className="run" onClick={() => setEnviado(total)}>
            Enviar a {alertas.length} zonas · {total.toLocaleString('es-CO')} hogares (simulado)
          </button>
        ))}
    </div>
  )
}
