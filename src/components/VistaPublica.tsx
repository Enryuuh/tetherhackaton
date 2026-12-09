import { useEffect, useMemo, useRef, useState } from 'react'
import { AMENAZA_LABEL, AMENAZAS, claveZona, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_COLOR, NIVEL_LABEL, NIVELES, type Amenaza, type Nivel } from '../data/schema'
import { parseCSV, type Fila, type ZonaReto } from '../data/reto'
import type { InmuebleEvaluado, Zona } from '../model/prioritize'
import { BarraNiveles } from './KeyAnswers'
import { COLOR_AMENAZA, Icono } from './iconos'

/**
 * Consulta ciudadana: cualquier persona busca su barrio y entiende su riesgo, qué problema tiene, qué hará la
 * Alcaldía y qué hacer en casa. Solo cifras agregadas por barrio (Ley 1581 de 2012): nunca viviendas ni hogares,
 * y los grupos de menos de 5 personas no se muestran con su número exacto.
 */

type AmenazaReal = Exclude<Amenaza, 'ninguna'>

interface Props {
  inmuebles: InmuebleEvaluado[]
  zonas: Zona[]
  zonasReto?: ZonaReto[]
  onVerEnMapa: (zona: string) => void
}

interface Barrio {
  nombre: string
  clave: string
  localidad: string
  n: number
  personas: number
  niveles: Record<Nivel, number>
  nivel: Nivel
  scoreMedio: number
  amenazas: AmenazaReal[]
  zonas: Zona[]
  menores5: number
  mayores: number
  discapacidad: number
  informales: number
  sinVisita2026: number
  nuevas2026: number
  amenazaAlta: number
  cercaCauce: number
  pendienteMedia: number
}

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

/** Menos de 5 personas no se publica con número exacto (minimización de datos) */
const protegido = (n: number) => (n === 0 ? '0' : n < 5 ? 'menos de 5' : n.toLocaleString('es-CO'))

/**
 * Nivel del barrio para la ciudadanía, según qué parte de sus viviendas está en riesgo alto o crítico
 * (el promedio escondería las casas críticas): crítico si ≥ 10 % son críticas; alto si ≥ 25 % son altas o
 * críticas; medio si ≥ 10 %; bajo en otro caso.
 */
export function nivelBarrio(niveles: Record<Nivel, number>, n: number): Nivel {
  if (!n) return 'bajo'
  const altas = (niveles.alto + niveles.critico) / n
  if (niveles.critico / n >= 0.1) return 'critico'
  if (altas >= 0.25) return 'alto'
  if (altas >= 0.1) return 'medio'
  return 'bajo'
}

const QUE_PASA: Record<AmenazaReal, string> = {
  inundacion: 'En temporada de lluvias el arroyo o cauce cercano se desborda en minutos y el agua entra a las viviendas más cercanas. En Barranquilla el arroyo corre por la calle: no se debe cruzar.',
  deslizamiento: 'Las viviendas están en ladera, con pendientes altas y terreno que se mueve con las lluvias fuertes. Un deslizamiento puede dañar o tumbar las casas de abajo y de arriba.',
  incendio: 'En temporada seca, los lotes con maleza y las zonas verdes cercanas pueden incendiarse y el fuego puede pasar a las casas vecinas.',
}

const QUE_HACER: Record<AmenazaReal, { antes: string[]; durante: string[]; despues: string[] }> = {
  inundacion: {
    antes: ['Ten lista una mochila con documentos, linterna, agua y medicinas.', 'Sube del piso los electrodomésticos y papeles importantes.', 'No arrojes basura al arroyo ni a los sumideros: tapan el paso del agua.'],
    durante: ['No cruces el arroyo a pie ni en carro, aunque parezca poco profundo.', 'Corta la luz y el gas y sube a un lugar alto.', 'Sigue las indicaciones de los organismos de socorro.'],
    despues: ['No regreses hasta que lo indiquen las autoridades.', 'No consumas agua ni alimentos que tocó la inundación.', 'Reporta daños en la vivienda para que la revisen.'],
  },
  deslizamiento: {
    antes: ['Fíjate en grietas nuevas en paredes, pisos o en el terreno, y en árboles o postes inclinados.', 'No hagas cortes en la ladera ni rellenos sin asesoría.', 'Recoge el agua lluvia y llévala a desagües: el agua suelta ablanda el suelo.'],
    durante: ['Si oyes ruidos fuertes del terreno o ves que se mueve, sal de inmediato hacia un lado, nunca ladera abajo.', 'Avisa a tus vecinos.', 'Llama al 123.'],
    despues: ['Aléjate de la zona: puede haber otro deslizamiento.', 'No entres a viviendas dañadas.', 'Pide una visita técnica antes de volver.'],
  },
  incendio: {
    antes: ['Mantén limpio de maleza y basura el frente de tu casa y los lotes cercanos.', 'No quemes basura ni hojas.', 'Ten a mano agua y una manguera en temporada seca.'],
    durante: ['Aléjate del humo y del fuego en dirección contraria al viento.', 'Llama al 123 y no intentes apagar un incendio grande.', 'Cierra puertas y ventanas si el fuego está cerca.'],
    despues: ['No regreses hasta que los bomberos lo autoricen.', 'Revisa que no queden brasas encendidas.', 'Reporta daños en la vivienda.'],
  },
}

const QUE_HARA: Record<string, string> = {
  reubicar: 'Trasladar a las familias en riesgo crítico a un lugar seguro y proteger con obras al resto de la zona.',
  mitigar: 'Hacer obras que bajan la amenaza: canalizar o limpiar el arroyo, muros de contención o franjas cortafuego.',
  comunicar: 'Alerta temprana, simulacros y un plan comunitario con las familias.',
  vigilar: 'Monitoreo comunitario y revisión en cada temporada de lluvias.',
}

export default function VistaPublica({ inmuebles, zonas, zonasReto, onVerEnMapa }: Props) {
  const [texto, setTexto] = useState('')
  const [abierta, setAbierta] = useState(false)
  const [activa, setActiva] = useState(0)
  const [filtro, setFiltro] = useState<AmenazaReal | 'todas'>('todas')
  const [orden, setOrden] = useState<'riesgo' | 'nombre'>('riesgo')
  const [sel, setSel] = useState<string | null>(null)
  const [eventos, setEventos] = useState<Fila[]>([])
  const detalle = useRef<HTMLElement>(null)

  // Historial de emergencias del sample (público y agregado por barrio)
  useEffect(() => {
    if (!zonasReto) return
    let vivo = true
    fetch('/data/reto/eventos_historicos.csv')
      .then((r) => (r.ok ? r.text() : ''))
      .then((t) => vivo && t && setEventos(parseCSV(t)))
      .catch(() => undefined)
    return () => {
      vivo = false
    }
  }, [zonasReto])

  const barrios = useMemo<Barrio[]>(() => {
    const zonaPorClave = new Map(zonas.map((z) => [z.barrio, z]))
    const acc = new Map<string, InmuebleEvaluado[]>()
    for (const e of inmuebles) {
      if (e.inmueble.amenaza_tipo === 'ninguna') continue
      const k = e.inmueble.barrio
      const l = acc.get(k) ?? []
      l.push(e)
      acc.set(k, l)
    }
    return [...acc.entries()].map(([nombre, items]) => {
      const niveles: Record<Nivel, number> = { bajo: 0, medio: 0, alto: 0, critico: 0 }
      let personas = 0
      let suma = 0
      let menores5 = 0
      let mayores = 0
      let discapacidad = 0
      let informales = 0
      let nuevas2026 = 0
      let sinVisita2026 = 0
      let amenazaAlta = 0
      let cercaCauce = 0
      let pendiente = 0
      let conPendiente = 0
      const am = new Set<AmenazaReal>()
      const zs = new Set<string>()
      for (const e of items) {
        const i = e.inmueble
        niveles[e.riesgo.nivel]++
        personas += i.personas
        suma += e.riesgo.score
        if (i.informal) informales++
        am.add(i.amenaza_tipo as AmenazaReal)
        zs.add(claveZona(i))
        const r = i.reto
        if (r) {
          menores5 += r.menores_5
          mayores += r.adultos_mayores
          discapacidad += r.discapacidad
          if (r.nivel_amenaza === 'alta') amenazaAlta++
          if (r.distancia_cauce_m != null && r.distancia_cauce_m < 80) cercaCauce++
          if (i.amenaza_tipo === 'deslizamiento') {
            pendiente += r.pendiente_pct
            conPendiente++
          }
          if (r.anio_construccion >= 2026) {
            nuevas2026++
            if (!r.ultima_visita) sinVisita2026++
          }
        }
      }
      const scoreMedio = suma / items.length
      const nivel = nivelBarrio(niveles, items.length)
      const zonasB = [...zs].map((z) => zonaPorClave.get(z)).filter((z): z is Zona => !!z).sort((a, b) => a.orden - b.orden)
      return {
        nombre,
        clave: zonasB[0]?.barrio ?? nombre,
        localidad: items[0].inmueble.localidad,
        n: items.length,
        personas,
        niveles,
        nivel,
        scoreMedio,
        amenazas: AMENAZAS.filter((a) => am.has(a)),
        zonas: zonasB,
        menores5,
        mayores,
        discapacidad,
        informales,
        nuevas2026,
        sinVisita2026,
        amenazaAlta,
        cercaCauce,
        pendienteMedia: conPendiente ? pendiente / conPendiente : 0,
      }
    })
  }, [inmuebles, zonas])

  const rangoNivel = (n: Nivel) => NIVELES.indexOf(n)
  const lista = useMemo(() => {
    const q = sinTildes(texto)
    return barrios
      .filter((b) => filtro === 'todas' || b.amenazas.includes(filtro))
      .filter((b) => !q || sinTildes(b.nombre).includes(q) || sinTildes(b.localidad).includes(q) || b.zonas.some((z) => sinTildes(z.barrio).includes(q)))
      .sort((a, b) => (orden === 'nombre' ? a.nombre.localeCompare(b.nombre, 'es') : rangoNivel(b.nivel) - rangoNivel(a.nivel) || b.scoreMedio - a.scoreMedio))
  }, [barrios, texto, filtro, orden])

  const sugerencias = texto.trim() ? lista.slice(0, 8) : []
  const barrio = barrios.find((b) => b.nombre === sel) ?? null

  const elegir = (nombre: string) => {
    setSel(nombre)
    setTexto('')
    setAbierta(false)
    // En pantallas angostas el detalle queda debajo: se lleva a la vista
    if (window.matchMedia('(max-width: 1100px)').matches) requestAnimationFrame(() => detalle.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const evBarrio = useMemo(() => {
    if (!barrio) return null
    const ev = eventos.filter((e) => sinTildes(e.barrio ?? '') === sinTildes(barrio.nombre))
    if (!ev.length) return { n: 0, ultimo: '', personas: 0, viviendas: 0, maxLluvia: 0 }
    const fechas = ev.map((e) => e.fecha).sort()
    return {
      n: ev.length,
      ultimo: fechas.at(-1) ?? '',
      personas: ev.reduce((s, e) => s + (+e.personas_afectadas || 0), 0),
      viviendas: ev.reduce((s, e) => s + (+e.viviendas_afectadas || 0) + (+e.viviendas_destruidas || 0), 0),
      maxLluvia: Math.max(...ev.map((e) => +e.lluvia_mm_24h || 0)),
    }
  }, [barrio, eventos])

  const umbral = (z: Zona) => zonasReto?.find((r) => r.clave === z.barrio || z.barrio.startsWith(r.id_zona))?.umbral_lluvia_mm_h ?? null

  const totalCriticos = barrios.reduce((s, b) => s + b.niveles.critico, 0)

  return (
    <div className="main pub">
      <section className="pub-hero card">
        <div className="eyebrow">Consulta ciudadana · Previene Quilla</div>
        <h2>¿Tu barrio está en zona de riesgo?</h2>
        <p className="muted">
          Escribe el nombre de tu barrio para ver qué amenaza tiene, qué tan grave es, qué hará la Alcaldía y qué puedes hacer tú. {barrios.length} barrios en zona de
          amenaza, {totalCriticos} viviendas en riesgo crítico.
        </p>
        <div className="pub-buscador" role="combobox" aria-expanded={abierta && sugerencias.length > 0} aria-haspopup="listbox" aria-owns="pub-sugerencias">
          <span className="pub-lupa" aria-hidden="true">
            ⌕
          </span>
          <input
            type="search"
            value={texto}
            placeholder="Ej.: Las Garzas, Loma Verde, San Isidro…"
            aria-label="Buscar barrio"
            aria-autocomplete="list"
            aria-controls="pub-sugerencias"
            aria-activedescendant={abierta && sugerencias[activa] ? `pub-sug-${activa}` : undefined}
            onChange={(e) => (setTexto(e.target.value), setAbierta(true), setActiva(0))}
            onFocus={() => setAbierta(true)}
            onBlur={() => setTimeout(() => setAbierta(false), 150)}
            onKeyDown={(e) => {
              if (!sugerencias.length) return
              if (e.key === 'ArrowDown') (e.preventDefault(), setActiva((a) => (a + 1) % sugerencias.length))
              else if (e.key === 'ArrowUp') (e.preventDefault(), setActiva((a) => (a - 1 + sugerencias.length) % sugerencias.length))
              else if (e.key === 'Enter') (e.preventDefault(), elegir(sugerencias[activa].nombre))
              else if (e.key === 'Escape') setAbierta(false)
            }}
          />
          {abierta && sugerencias.length > 0 && (
            <ul id="pub-sugerencias" role="listbox" className="pub-sugerencias">
              {sugerencias.map((b, k) => (
                <li
                  key={b.nombre}
                  id={`pub-sug-${k}`}
                  role="option"
                  aria-selected={k === activa}
                  className={k === activa ? 'activa' : ''}
                  onMouseDown={(e) => (e.preventDefault(), elegir(b.nombre))}
                  onMouseEnter={() => setActiva(k)}
                >
                  <span className="pub-punto" style={{ background: NIVEL_COLOR[b.nivel] }} aria-hidden="true" />
                  <span>
                    <b>{b.nombre}</b> <small className="muted">{b.localidad}</small>
                  </span>
                  <span className="pub-sug-am">
                    {b.amenazas.map((a) => (
                      <Icono key={a} n={a} size={14} color={COLOR_AMENAZA[a]} />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {abierta && texto.trim() && !sugerencias.length && <div className="pub-sugerencias pub-vacio">No encontramos ese barrio en zona de amenaza.</div>}
        </div>
        <div className="pub-filtros">
          <div className="seg-mapa" role="group" aria-label="Filtrar por amenaza">
            <button className={filtro === 'todas' ? 'on' : ''} onClick={() => setFiltro('todas')}>
              Todas
            </button>
            {AMENAZAS.map((a) => (
              <button key={a} className={filtro === a ? 'on' : ''} onClick={() => setFiltro(a)}>
                <Icono n={a} size={13} color={COLOR_AMENAZA[a]} /> {AMENAZA_LABEL[a]}
              </button>
            ))}
          </div>
          <label className="small muted pub-orden">
            Ordenar
            <select value={orden} onChange={(e) => setOrden(e.target.value as 'riesgo' | 'nombre')}>
              <option value="riesgo">Más riesgo primero</option>
              <option value="nombre">Nombre (A–Z)</option>
            </select>
          </label>
        </div>
      </section>

      <div className="pub-cuerpo">
        <ul className="pub-grid" aria-label="Barrios en zona de amenaza">
          {lista.map((b) => (
            <li key={b.nombre}>
              <button className={`pub-tarjeta card ${sel === b.nombre ? 'sel' : ''}`} onClick={() => elegir(b.nombre)} aria-pressed={sel === b.nombre}>
                <span className="pub-tarjeta-cab">
                  <span>
                    <b>{b.nombre}</b>
                    <small className="muted">{b.localidad}</small>
                  </span>
                  <span className="pub-nivel" style={{ background: NIVEL_COLOR[b.nivel] }} title="Según la proporción de viviendas en riesgo alto o crítico">
                    {NIVEL_LABEL[b.nivel]}
                  </span>
                </span>
                <span className="pub-am">
                  {b.amenazas.map((a) => (
                    <span key={a} className="pub-am-chip" style={{ borderColor: COLOR_AMENAZA[a] }}>
                      <Icono n={a} size={13} color={COLOR_AMENAZA[a]} /> {AMENAZA_LABEL[a]}
                    </span>
                  ))}
                </span>
                <BarraNiveles niveles={b.niveles} total={b.n} />
                <span className="small muted">
                  {b.n} viviendas · {b.personas.toLocaleString('es-CO')} personas · {b.niveles.critico + b.niveles.alto} en riesgo alto o crítico
                </span>
              </button>
            </li>
          ))}
          {!lista.length && <li className="muted">Ningún barrio coincide con la búsqueda.</li>}
        </ul>

        <section ref={detalle} className="pub-detalle card" aria-live="polite">
          {!barrio ? (
            <div className="pub-placeholder">
              <Icono n="pin" size={36} />
              <p>
                <b>Busca o elige un barrio</b>
              </p>
              <p className="small muted">Verás su nivel de riesgo, el problema que tiene, lo que hará la Alcaldía y qué hacer en tu casa.</p>
            </div>
          ) : (
            <>
              <header className="pub-det-cab">
                <div>
                  <div className="eyebrow">{barrio.localidad}</div>
                  <h2>{barrio.nombre}</h2>
                </div>
                <span className="pub-nivel grande" style={{ background: NIVEL_COLOR[barrio.nivel] }}>
                  Riesgo {NIVEL_LABEL[barrio.nivel].toLowerCase()}
                </span>
              </header>

              <div className="pub-stats">
                <div>
                  <b>{barrio.n}</b>
                  <span>viviendas en zona de amenaza</span>
                </div>
                <div>
                  <b>{barrio.personas.toLocaleString('es-CO')}</b>
                  <span>personas viven en ellas</span>
                </div>
                <div>
                  <b style={{ color: NIVEL_COLOR.critico }}>{barrio.niveles.critico}</b>
                  <span>en riesgo crítico</span>
                </div>
                <div>
                  <b style={{ color: NIVEL_COLOR.alto }}>{barrio.niveles.alto}</b>
                  <span>en riesgo alto</span>
                </div>
              </div>
              <BarraNiveles niveles={barrio.niveles} total={barrio.n} />
              <p className="small muted pub-nota-nivel">
                El nivel del barrio sale de la proporción de viviendas en riesgo alto o crítico ({Math.round(((barrio.niveles.alto + barrio.niveles.critico) / barrio.n) * 100)} %
                aquí). El riesgo de cada vivienda combina la amenaza del sitio con qué tan frágiles son la construcción y el hogar.
              </p>

              <h3>¿Qué problema tiene?</h3>
              {barrio.amenazas.map((a) => (
                <div key={a} className="pub-problema" style={{ borderColor: COLOR_AMENAZA[a] }}>
                  <b>
                    <Icono n={a} size={15} color={COLOR_AMENAZA[a]} /> {AMENAZA_LABEL[a]}
                  </b>
                  <p className="small">{QUE_PASA[a]}</p>
                </div>
              ))}
              <ul className="pub-hechos small">
                {barrio.amenazaAlta > 0 && (
                  <li>
                    {barrio.amenazaAlta} de {barrio.n} viviendas están en la franja de <b>amenaza alta</b>.
                  </li>
                )}
                {barrio.cercaCauce > 0 && (
                  <li>
                    {barrio.cercaCauce} viviendas están a <b>menos de 80 m del cauce</b>.
                  </li>
                )}
                {barrio.pendienteMedia > 0 && (
                  <li>
                    La pendiente media del terreno es de <b>{Math.round(barrio.pendienteMedia)} %</b>.
                  </li>
                )}
                {barrio.informales > 0 && (
                  <li>
                    {Math.round((barrio.informales / barrio.n) * 100)} % de las viviendas son de <b>ocupación informal</b>.
                  </li>
                )}
                {barrio.nuevas2026 > 0 && (
                  <li>
                    {barrio.nuevas2026} construcciones nuevas de 2026 en zona de amenaza{barrio.sinVisita2026 > 0 ? `, ${barrio.sinVisita2026} sin visita técnica` : ''}.
                  </li>
                )}
                {evBarrio && evBarrio.n > 0 && (
                  <li>
                    <b>{evBarrio.n} emergencias</b> registradas desde 2015 (la última el {new Date(evBarrio.ultimo + 'T12:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}),
                    con {evBarrio.viviendas} viviendas y {protegido(evBarrio.personas)} personas afectadas. El peor día llovieron {Math.round(evBarrio.maxLluvia)} mm.
                  </li>
                )}
              </ul>

              {(barrio.menores5 > 0 || barrio.mayores > 0 || barrio.discapacidad > 0) && (
                <p className="small pub-vuln">
                  En estas viviendas viven {protegido(barrio.menores5)} niños menores de 5 años, {protegido(barrio.mayores)} adultos mayores y {protegido(barrio.discapacidad)}{' '}
                  personas con discapacidad: son la prioridad del plan.
                </p>
              )}

              <h3>¿Qué hará la Alcaldía?</h3>
              {barrio.zonas.map((z) => {
                const u = umbral(z)
                return (
                  <div key={z.barrio} className="pub-plan">
                    <div className="row between gap">
                      <span className="small">
                        Zona <b>{z.barrio}</b> · prioridad #{z.orden} de {zonas.length}
                      </span>
                      <span className="chip con-icono" style={{ background: MEDIDA_COLOR[z.medida] }}>
                        <Icono n={z.medida} size={12} grosor={2.6} />
                        {MEDIDA_LABEL[z.medida]}
                      </span>
                    </div>
                    <p className="small">
                      <b>{QUE_HARA[z.medida]}</b> {z.razon}
                    </p>
                    {u != null && (
                      <p className="small muted">
                        <Icono n="campana" size={13} /> Esta zona entra en alerta cuando llueven más de <b>{u} mm en una hora</b>. Si autorizaste notificaciones, te
                        avisamos por tu canal de contacto.
                      </p>
                    )}
                  </div>
                )
              })}

              <h3>¿Qué hacer en tu casa?</h3>
              {barrio.amenazas.map((a) => (
                <div key={a} className="pub-hacer">
                  <b className="small">
                    <Icono n={a} size={14} color={COLOR_AMENAZA[a]} /> {AMENAZA_LABEL[a]}
                  </b>
                  <div className="pub-hacer-grid">
                    {(['antes', 'durante', 'despues'] as const).map((m) => (
                      <div key={m}>
                        <span className="eyebrow">{m === 'despues' ? 'Después' : m === 'antes' ? 'Antes' : 'Durante'}</span>
                        <ul className="small">
                          {QUE_HACER[a][m].map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <div className="row gap pub-acciones">
                <button className="btn" onClick={() => onVerEnMapa(barrio.clave)}>
                  <Icono n="pin" size={14} /> Ver en el mapa
                </button>
                <span className="small muted">Emergencias: línea 123</span>
              </div>
              <p className="small muted pub-privacidad">
                Cifras agregadas por barrio a partir del sample oficial del reto (datos sintéticos). No se muestran viviendas, direcciones ni datos de hogares (Ley 1581
                de 2012); los grupos de menos de 5 personas no se publican con su número exacto.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
