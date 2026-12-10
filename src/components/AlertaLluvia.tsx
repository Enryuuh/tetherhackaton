import { useEffect, useMemo, useState } from 'react'
import type { Fila, ZonaReto } from '../data/reto'
import type { Inmueble } from '../data/schema'
import { horasConAlerta, mensajeZona, zonasEnAlerta, type SerieLluvia, type ZonaEnAlerta } from '../model/lluvia'

interface Props {
  serie: SerieLluvia
  zonas: ZonaReto[]
  data: Inmueble[]
  hogares: Fila[]
  hora: number
  onHora: (k: number) => void
  /** Solo el funcionario ve los teléfonos enmascarados y el envío por hogar */
  funcionario: boolean
  /** Auditoría en Supabase (envios_alerta) */
  onEnviado?: (e: { id_zona: string; hora: string; mensajes: number; canales: Record<string, number> }) => Promise<void>
  onZona: (clave: string) => void
  onCerrar: () => void
  /** Volver a las alertas por temporada */
  onTemporada?: () => void
}

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button className="btn" onClick={() => navigator.clipboard?.writeText(texto).then(() => (setOk(true), setTimeout(() => setOk(false), 1500)), () => undefined)}>
      {ok ? '✓ Copiado' : '⧉ Copiar mensaje'}
    </button>
  )
}

/** Envío simulado: solo a hogares con acepta_notificaciones = True (Ley 1581 de 2012). */
function Envio({ a, hogares, data, hora, onEnviado }: { a: ZonaEnAlerta; hogares: Fila[]; data: Inmueble[]; hora: string; onEnviado?: Props['onEnviado'] }) {
  const [enviado, setEnviado] = useState(false)
  const [auditoria, setAuditoria] = useState('')
  const ids = useMemo(() => new Set(data.filter((i) => i.reto?.id_zona === a.zona.id_zona).map((i) => i.id)), [a, data])
  const destino = hogares.filter((h) => ids.has(h.id_inmueble) && h.acepta_notificaciones === 'True')
  return enviado ? (
    <div className="envio small">
      <b>Simulación: {destino.length} mensajes en cola</b>
      <ul>
        {destino.slice(0, 5).map((h) => (
          <li key={h.id_hogar}>
            {h.id_hogar} · {h.canal_contacto_preferido} · {h.telefono_enmascarado}
          </li>
        ))}
        {destino.length > 5 && <li className="muted">y {destino.length - 5} más…</li>}
      </ul>
      <span className="muted">No sale ningún mensaje real: los teléfonos del sample son ficticios y enmascarados. {auditoria}</span>
    </div>
  ) : (
    <button
      className="btn"
      disabled={!hogares.length}
      title={hogares.length ? undefined : 'Inicia sesión como funcionario para leer los hogares'}
      onClick={() => {
        setEnviado(true)
        const canales: Record<string, number> = {}
        for (const h of destino) canales[h.canal_contacto_preferido] = (canales[h.canal_contacto_preferido] ?? 0) + 1
        onEnviado?.({ id_zona: a.zona.id_zona, hora, mensajes: destino.length, canales }).then(
          () => setAuditoria('Quedó registrado en la auditoría (Supabase).'),
          () => setAuditoria('No se pudo registrar en la auditoría.'),
        )
      }}
    >
      ✉ Simular envío{hogares.length ? ` a ${destino.length} hogares` : ' (requiere sesión)'}
    </button>
  )
}

export default function AlertaLluvia({ serie, zonas, data, hogares, hora, onHora, funcionario, onEnviado, onZona, onCerrar, onTemporada }: Props) {
  const conAlerta = useMemo(() => horasConAlerta(serie, zonas), [serie, zonas])
  const alertas = useMemo(() => zonasEnAlerta(serie, hora, zonas, data), [serie, hora, zonas, data])
  const etiqueta = serie.horas[hora] ?? ''
  const anterior = [...conAlerta].reverse().find((k) => k < hora)
  const siguiente = conAlerta.find((k) => k > hora)
  // Reproducir el mes: corre rápido por las horas sin alerta y se detiene un momento en las que sí tienen
  const [reproduciendo, setReproduciendo] = useState(false)
  const enAlertaAhora = conAlerta.includes(hora)
  useEffect(() => {
    if (!reproduciendo) return
    if (hora >= serie.horas.length - 1) {
      setReproduciendo(false)
      return
    }
    const id = setTimeout(() => onHora(hora + 1), enAlertaAhora ? 1100 : 35)
    return () => clearTimeout(id)
  }, [reproduciendo, hora, enAlertaAhora, serie.horas.length, onHora])
  return (
    <aside className="panel card alertas">
      <button className="close" onClick={onCerrar} aria-label="Cerrar">
        ×
      </button>
      {onTemporada && (
        <div className="seg-mapa modo-alerta" role="group" aria-label="Tipo de alerta">
          <button onClick={onTemporada}>Temporada</button>
          <button className="on">Lluvia por hora</button>
        </div>
      )}
      <div className="eyebrow">Alerta temprana por lluvia · septiembre 2026</div>
      <h2>¿A quién avisar?</h2>
      <p className="small muted">
        Una zona entra en alerta cuando la lluvia de una hora en su estación supera su umbral. Hay {conAlerta.length} horas con alguna zona en alerta este mes.
      </p>
      <div className="row between">
        <button className="btn" disabled={anterior == null} onClick={() => anterior != null && onHora(anterior)}>
          ◀ Alerta anterior
        </button>
        <b>{etiqueta}</b>
        <button className="btn" disabled={siguiente == null} onClick={() => siguiente != null && onHora(siguiente)}>
          Siguiente ▶
        </button>
      </div>
      <div className="row gap reproducir">
        <button
          className="btn"
          onClick={() => {
            if (!reproduciendo && hora >= serie.horas.length - 1) onHora(0)
            setReproduciendo((r) => !r)
          }}
          aria-pressed={reproduciendo}
          title="Recorre septiembre hora por hora y se detiene en cada alerta"
        >
          {reproduciendo ? '❚❚ Pausa' : '▶ Reproducir el mes'}
        </button>
        <input
          type="range"
          min={0}
          max={serie.horas.length - 1}
          value={hora}
          onChange={(e) => (setReproduciendo(false), onHora(+e.target.value))}
          aria-label="Hora de septiembre de 2026"
          className={enAlertaAhora ? 'en-alerta' : ''}
        />
      </div>
      {alertas.length === 0 ? (
        <p className="small">Sin zonas sobre el umbral a esta hora.</p>
      ) : (
        alertas.map((a) => (
          <div key={a.zona.id_zona} className="alerta-item">
            <div className="row between">
              <button className="link" onClick={() => onZona(a.zona.clave)}>
                <b>{a.zona.clave}</b>
              </button>
              <span className="tag roja">
                {a.lluvia.toFixed(1)} / {a.umbral} mm
              </span>
            </div>
            <div className="small">
              {a.inmuebles} inmuebles · {a.personas} personas · {a.notificables} hogares autorizaron mensajes (
              {Object.entries(a.canales)
                .map(([c, n]) => `${c} ${n}`)
                .join(', ')}
              ) · {a.sinAutorizacion} solo por alerta general.
            </div>
            <pre className="mensaje">{mensajeZona(a, etiqueta)}</pre>
            <div className="row gap">
              <Copiar texto={mensajeZona(a, etiqueta)} />
              {funcionario && <Envio key={`${a.zona.id_zona}-${hora}`} a={a} hogares={hogares} data={data} hora={etiqueta} onEnviado={onEnviado} />}
            </div>
          </div>
        ))
      )}
      <p className="small muted">
        La alerta general de zona no lleva datos personales y puede ir por perifoneo, radio o redes. Los mensajes a un hogar solo van a quienes autorizaron (
        <code>acepta_notificaciones</code>, Ley 1581 de 2012).
      </p>
    </aside>
  )
}
