import { useMemo, useState } from 'react'
import { AMENAZA_LABEL, AMENAZAS, claveZona, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_COLOR, NIVEL_LABEL, NIVELES, type Nivel } from '../data/schema'
import { principalesFactores, type InmuebleEvaluado } from '../model/prioritize'
import { ETIQUETA_VARIABLE } from './etiquetas'
import { fmt1 } from './format'

interface Props {
  inmuebles: InmuebleEvaluado[]
  posicion: Map<string, number>
  pesoFisica: number
  despues: boolean
  seleccionado: string | null
  onSelect: (zona: string, id: string) => void
}

const unicos = (xs: string[]) => [...new Set(xs)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'))

/** Lista priorizada de inmuebles con filtros por localidad, barrio, zona, amenaza y nivel (solo funcionario). */
export default function ListaInmuebles({ inmuebles, posicion, pesoFisica, despues, seleccionado, onSelect }: Props) {
  const [localidad, setLocalidad] = useState('')
  const [barrio, setBarrio] = useState('')
  const [zona, setZona] = useState('')
  const [amenaza, setAmenaza] = useState('')
  const [nivel, setNivel] = useState<Nivel | ''>('')
  const [limite, setLimite] = useState(60)

  const ordenados = useMemo(() => [...inmuebles].sort((a, b) => (posicion.get(a.inmueble.id) ?? 0) - (posicion.get(b.inmueble.id) ?? 0)), [inmuebles, posicion])
  const localidades = useMemo(() => unicos(inmuebles.map((e) => e.inmueble.localidad)), [inmuebles])
  const barrios = useMemo(() => unicos(inmuebles.filter((e) => !localidad || e.inmueble.localidad === localidad).map((e) => e.inmueble.barrio)), [inmuebles, localidad])
  const zonas = useMemo(() => unicos(inmuebles.map((e) => claveZona(e.inmueble))), [inmuebles])
  const filtrados = ordenados.filter(
    (e) =>
      (!localidad || e.inmueble.localidad === localidad) &&
      (!barrio || e.inmueble.barrio === barrio) &&
      (!zona || claveZona(e.inmueble) === zona) &&
      (!amenaza || e.inmueble.amenaza_tipo === amenaza) &&
      (!nivel || e.riesgo.nivel === nivel),
  )

  return (
    <div className="lista-inm">
      <div className="filtros">
        <select className="buscar" value={localidad} onChange={(e) => (setLocalidad(e.target.value), setBarrio(''))} aria-label="Localidad">
          <option value="">Todas las localidades</option>
          {localidades.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select className="buscar" value={barrio} onChange={(e) => setBarrio(e.target.value)} aria-label="Barrio">
          <option value="">Todos los barrios</option>
          {barrios.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <select className="buscar" value={zona} onChange={(e) => setZona(e.target.value)} aria-label="Zona">
          <option value="">Todas las zonas</option>
          {zonas.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
        <select className="buscar" value={amenaza} onChange={(e) => setAmenaza(e.target.value)} aria-label="Tipo de amenaza">
          <option value="">Todas las amenazas</option>
          {AMENAZAS.map((a) => (
            <option key={a} value={a}>
              {AMENAZA_LABEL[a]}
            </option>
          ))}
        </select>
        <select className="buscar" value={nivel} onChange={(e) => setNivel(e.target.value as Nivel | '')} aria-label="Nivel de riesgo">
          <option value="">Todos los niveles</option>
          {[...NIVELES].reverse().map((n) => (
            <option key={n} value={n}>
              {NIVEL_LABEL[n]}
            </option>
          ))}
        </select>
      </div>
      <div className="small muted">
        {filtrados.length.toLocaleString('es-CO')} inmuebles · ordenados por posición en la priorización
      </div>
      <ol className="ranking inm">
        {filtrados.slice(0, limite).map((e) => {
          const nv = despues ? e.nivelDespues : e.riesgo.nivel
          const factores = principalesFactores(e, pesoFisica, 2).map((k) => ETIQUETA_VARIABLE[k] ?? k)
          return (
            <li
              key={e.inmueble.id}
              className={e.inmueble.id === seleccionado ? 'sel' : ''}
              onClick={() => onSelect(claveZona(e.inmueble), e.inmueble.id)}
              tabIndex={0}
              onKeyDown={(ev) => ev.key === 'Enter' && onSelect(claveZona(e.inmueble), e.inmueble.id)}
            >
              <span className="orden">{posicion.get(e.inmueble.id)}</span>
              <span className="nombre">
                {e.inmueble.id} · {e.inmueble.barrio}
                <small>
                  {AMENAZA_LABEL[e.inmueble.amenaza_tipo]} · {e.inmueble.personas} pers. · {factores.join(', ')}
                  {e.inmueble.reto?.construccion_nueva ? ' · nueva 2026' : ''}
                </small>
              </span>
              <span className="chip" style={{ background: MEDIDA_COLOR[e.medida] }} title="Medida asignada">
                {MEDIDA_LABEL[e.medida]}
              </span>
              <span className="chip" style={{ background: NIVEL_COLOR[nv] }} title={NIVEL_LABEL[nv]}>
                {fmt1(despues ? e.scoreDespues : e.riesgo.score)}
              </span>
            </li>
          )
        })}
        {!filtrados.length && <li className="muted small">Ningún inmueble coincide con los filtros.</li>}
      </ol>
      {filtrados.length > limite && (
        <button className="btn" onClick={() => setLimite((l) => l + 120)}>
          Ver más ({(filtrados.length - limite).toLocaleString('es-CO')} restantes)
        </button>
      )}
    </div>
  )
}
