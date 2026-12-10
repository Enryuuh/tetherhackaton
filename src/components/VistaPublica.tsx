import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import { AMENAZA_LABEL, AMENAZAS, claveZona, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_COLOR, NIVEL_LABEL, NIVELES, type Amenaza, type Nivel } from '../data/schema'
import { MESES, RECOMENDACIONES, temporadaDe } from '../model/temporadas'
import { parseCSV, type Fila, type ZonaReto } from '../data/reto'
import type { InmuebleEvaluado, Zona } from '../model/prioritize'
import { BarraNiveles } from './KeyAnswers'
import { COLOR_AMENAZA, Icono } from './iconos'
import { BotonDictar, BotonEscuchar } from './LecturaVoz'
import type { SegmentoVoz } from '../accesibilidad/voz'

// Carga diferida del mapa: /consulta no descarga MapLibre hasta que el ciudadano despliega el mapa
const MapView = lazy(() => import('./Map'))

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
  /** Capas para el mapa desplegable en modo público (sin viviendas individuales, Ley 1581) */
  barriosGeo?: FeatureCollection | null
  amenazaGeo?: FeatureCollection | null
  tema?: 'claro' | 'oscuro'
  datasetId?: string
  /** Solo dentro de la app interna; en el link público no hay mapa de planeación */
  onVerEnMapa?: (zona: string) => void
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
  /** Calles y carreras de referencia en este barrio (sin números de puerta, Ley 1581) */
  vias: string[]
}

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

/** Normaliza abreviaturas colombianas (cll/cl → calle, cra/cr/kr → carrera, dg → diagonal, tv → transversal, av → avenida). */
function normalizarBusquedaVia(s: string): string {
  return sinTildes(s)
    .replace(/\b(cll|cl)\.?\s*/g, 'calle ')
    .replace(/\b(cra|cr|kr|kra)\.?\s*/g, 'carrera ')
    .replace(/\b(dg|diag)\.?\s*/g, 'diagonal ')
    .replace(/\b(tv|trans|transv)\.?\s*/g, 'transversal ')
    .replace(/\b(av|avda)\.?\s*/g, 'avenida ')
    .replace(/\s+/g, ' ')
    .trim()
}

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

/** Qué hacer si la emergencia ya está pasando (complementa las recomendaciones de prevención) */
const SI_PASA: Record<AmenazaReal, string> = {
  inundacion: 'Corta la luz y el gas, sube a un lugar alto y sigue las indicaciones de los socorristas.',
  deslizamiento: 'Avisa a tus vecinos, aléjate de la zona y no entres a viviendas dañadas.',
  incendio: 'Aléjate del humo en dirección contraria al viento y no intentes apagar un incendio grande.',
}

const QUE_HARA: Record<string, string> = {
  reubicar: 'Trasladar a las familias en riesgo crítico a un lugar seguro y proteger con obras al resto de la zona.',
  mitigar: 'Hacer obras que bajan la amenaza: canalizar o limpiar el arroyo, muros de contención o franjas cortafuego.',
  comunicar: 'Alerta temprana, simulacros y un plan comunitario con las familias.',
  vigilar: 'Monitoreo comunitario y revisión en cada temporada de lluvias.',
}

export default function VistaPublica({ inmuebles, zonas, zonasReto, barriosGeo, amenazaGeo, tema = 'claro', datasetId = 'reto', onVerEnMapa }: Props) {
  const [texto, setTexto] = useState('')
  const [abierta, setAbierta] = useState(false)
  const [activa, setActiva] = useState(0)
  const [sel, setSel] = useState<string | null>(null)
  const [verMapa, setVerMapa] = useState(false)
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
      const viasSet = new Set<string>()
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
          if (r.vias) for (const v of r.vias) viasSet.add(v)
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
        vias: [...viasSet].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })),
      }
    })
  }, [inmuebles, zonas])

  const rangoNivel = (n: Nivel) => NIVELES.indexOf(n)
  const viaCoincidente = (b: Barrio, qNorm: string): string | null => {
    if (!qNorm) return null
    return b.vias.find((v) => normalizarBusquedaVia(v).includes(qNorm)) ?? null
  }
  const lista = useMemo(() => {
    const q = normalizarBusquedaVia(texto)
    return barrios
      .filter(
        (b) =>
          !q ||
          sinTildes(b.nombre).includes(q) ||
          sinTildes(b.localidad).includes(q) ||
          b.zonas.some((z) => sinTildes(z.barrio).includes(q)) ||
          b.vias.some((v) => normalizarBusquedaVia(v).includes(q)),
      )
      .sort((a, b) => rangoNivel(b.nivel) - rangoNivel(a.nivel) || b.scoreMedio - a.scoreMedio)
  }, [barrios, texto])

  const sugerencias = texto.trim() ? lista.slice(0, 8) : []
  const barrio = barrios.find((b) => b.nombre === sel) ?? null
  const qNorm = normalizarBusquedaVia(texto)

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

  const mes = new Date().getMonth() + 1
  const temporada = temporadaDe(mes)

  /**
   * Ficha para leer en voz alta por segmentos (como un Markdown leído por un locutor):
   * título → párrafo de temporada → subtítulo por amenaza con recomendaciones numeradas →
   * qué hacer si pasa → lo que hará la Alcaldía → emergencias y cifras como nota.
   */
  const segmentosLecturaBarrio: SegmentoVoz[] = !barrio
    ? [
        {
          tipo: 'parrafo',
          texto:
            'Consulta ciudadana de Previene Quilla. Busca tu barrio, calle o carrera en el buscador, díctalo con el micrófono o toca un barrio de la lista. Te diremos el nivel de riesgo, qué hacer para protegerte y qué hará la Alcaldía. En emergencias, llama al uno dos tres.',
        },
      ]
    : [
        { tipo: 'titulo', texto: `${barrio.nombre}. Riesgo ${NIVEL_LABEL[barrio.nivel].toLowerCase()}.` },
        {
          tipo: 'parrafo',
          texto: `${MESES[mes - 1][0].toUpperCase() + MESES[mes - 1].slice(1)}: ${temporada.nombre}. ${
            barrio.amenazas.some((a) => temporada.amenazas.includes(a))
              ? `Ahora es cuando más cuidado debes tener con ${barrio.amenazas.filter((a) => temporada.amenazas.includes(a)).map((a) => AMENAZA_LABEL[a].toLowerCase()).join(' y ')}.`
              : 'Tu amenaza no está en su temporada fuerte, pero prepárate igual.'
          }`,
        },
        ...barrio.amenazas.flatMap(
          (a): SegmentoVoz[] => [
            { tipo: 'subtitulo', texto: `${AMENAZA_LABEL[a]}: qué hacer` },
            ...RECOMENDACIONES[a].map((t, i) => ({ tipo: 'item' as const, texto: t, orden: i + 1 })),
            { tipo: 'parrafo', texto: `Si pasa: ${SI_PASA[a]}` },
          ],
        ),
        { tipo: 'subtitulo', texto: 'Lo que hará la Alcaldía' },
        ...barrio.zonas.map((z) => ({ tipo: 'parrafo' as const, texto: `${z.barrio}: ${QUE_HARA[z.medida]}` })),
        { tipo: 'parrafo', texto: 'En emergencias, llama al uno dos tres.' },
        {
          tipo: 'nota',
          texto: `${barrio.n} viviendas en zona de amenaza, ${barrio.personas.toLocaleString('es-CO')} personas, ${barrio.niveles.critico} en riesgo crítico.`,
        },
        ...(evBarrio && evBarrio.n > 0
          ? [{ tipo: 'nota' as const, texto: `Desde dos mil quince van ${evBarrio.n} emergencias registradas en este barrio.` }]
          : []),
      ]

  return (
    <div className="main pub">
      <section className="pub-hero">
        <h2>¿Tu barrio está en riesgo?</h2>
        <p className="pub-sub">Busca por barrio, calle o carrera y mira qué hacer para protegerte.</p>
        <div className="pub-barra-busqueda">
          <div className="pub-buscador" role="combobox" aria-expanded={abierta && sugerencias.length > 0} aria-haspopup="listbox" aria-owns="pub-sugerencias">
            <span className="pub-lupa" aria-hidden="true">
              ⌕
            </span>
            <input
              type="search"
              value={texto}
              placeholder="Ej.: Las Garzas, Calle 60 o Carrera 28"
              aria-label="Buscar por barrio, calle o carrera"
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
            <BotonDictar
              onTexto={(t) => {
                setTexto(t)
                setAbierta(true)
                setActiva(0)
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
                    <span className="pub-sug-nom">
                      <b>{b.nombre}</b>
                      {qNorm && !sinTildes(b.nombre).includes(qNorm) && viaCoincidente(b, qNorm) && (
                        <span className="tag pub-via-tag">{viaCoincidente(b, qNorm)}</span>
                      )}
                    </span>
                    <span className="pub-sug-am">
                      {b.amenazas.map((a) => (
                        <Icono key={a} n={a} size={16} color={COLOR_AMENAZA[a]} />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {abierta && texto.trim() && !sugerencias.length && (
              <div className="pub-sugerencias pub-vacio">No encontramos ese barrio, calle o carrera en zona de amenaza.</div>
            )}
          </div>
          <button
            className={`btn pub-btn-mapa ${verMapa ? 'activo' : ''}`}
            onClick={() => setVerMapa((v) => !v)}
            aria-expanded={verMapa}
            data-guia="Desplegar mapa. Si lo pulsas, aparece el mapa público de zonas de riesgo de Barranquilla, contado por zonas y sin direcciones exactas."
          >
            <Icono n="pin" size={17} /> {verMapa ? 'Ocultar mapa' : 'Desplegar mapa'}
          </button>
        </div>
      </section>

      {verMapa && (
        <section className="pub-mapa-box card" aria-label="Mapa público de zonas de riesgo">
          <Suspense fallback={<div className="map-estado"><div className="spinner" /><span>Cargando mapa público…</span></div>}>
            <MapView
              key={`pub-${tema}`}
              tema={tema}
              inmuebles={inmuebles}
              zonas={zonas}
              barrios={barriosGeo ?? null}
              amenaza={amenazaGeo ?? null}
              despues={false}
              zonaSel={barrio?.clave ?? null}
              inmuebleSel={null}
              publico={true}
              modoReto="hex"
              capasCiudad={!amenazaGeo}
              datasetId={`pub-${datasetId}`}
              onSelect={(claveZ) => {
                const encontrado = barrios.find((b) => b.clave === claveZ || b.zonas.some((z) => z.barrio === claveZ))
                if (encontrado) elegir(encontrado.nombre)
              }}
            />
          </Suspense>
          <div className="leyenda-mini card">
            {(['critico', 'alto', 'medio', 'bajo'] as const).map((n) => (
              <span key={n} className={`lv ${n}`}>
                {NIVEL_LABEL[n]}
              </span>
            ))}
            <span className="small muted">Mapa público agregado por zona (Ley 1581 de 2012)</span>
          </div>
        </section>
      )}

      <div className="pub-cuerpo">
        <ul className="pub-lista" aria-label="Barrios en zona de amenaza">
          {lista.map((b) => (
            <li key={b.nombre}>
              <button
                className={`pub-item ${sel === b.nombre ? 'sel' : ''}`}
                onClick={() => elegir(b.nombre)}
                aria-pressed={sel === b.nombre}
                data-guia={`${b.nombre}, en riesgo ${NIVEL_LABEL[b.nivel].toLowerCase()}. Si lo pulsas, te muestro qué hacer para protegerte en este barrio y qué hará la Alcaldía.`}
              >
                <span className="pub-punto" style={{ background: NIVEL_COLOR[b.nivel] }} aria-hidden="true" />
                <span className="pub-item-nom">{b.nombre}</span>
                <span className="pub-item-niv">{NIVEL_LABEL[b.nivel]}</span>
              </button>
            </li>
          ))}
          {!lista.length && <li className="muted">Ningún barrio coincide.</li>}
        </ul>

        <section ref={detalle} className="pub-detalle card" aria-live="polite">
          {!barrio ? (
            <div className="pub-placeholder">
              <Icono n="pin" size={40} />
              <p>
                <b>Elige tu barrio</b>
              </p>
              <p className="muted">Te diremos qué hacer, en palabras sencillas.</p>
              <BotonEscuchar texto={segmentosLecturaBarrio} etiqueta="Escuchar instrucciones" />
            </div>
          ) : (
            <>
              <header className="pub-det-cab">
                <h2>{barrio.nombre}</h2>
                <span className="pub-nivel grande" style={{ background: NIVEL_COLOR[barrio.nivel] }}>
                  Riesgo {NIVEL_LABEL[barrio.nivel].toLowerCase()}
                </span>
              </header>
              <BotonEscuchar texto={segmentosLecturaBarrio} etiqueta={`Escuchar todo sobre ${barrio.nombre}`} />

              <p className="pub-temporada">
                <b>{MESES[mes - 1][0].toUpperCase() + MESES[mes - 1].slice(1)}:</b> {temporada.nombre.toLowerCase()}.{' '}
                {barrio.amenazas.some((a) => temporada.amenazas.includes(a))
                  ? `Ahora es cuando más cuidado debes tener con ${barrio.amenazas.filter((a) => temporada.amenazas.includes(a)).map((a) => AMENAZA_LABEL[a].toLowerCase()).join(' y ')}.`
                  : 'Tu amenaza no está en su temporada fuerte, pero prepárate igual.'}
              </p>

              {barrio.amenazas.map((a) => (
                <div key={a} className="pub-reco" style={{ borderColor: COLOR_AMENAZA[a] }}>
                  <h3>
                    <Icono n={a} size={22} color={COLOR_AMENAZA[a]} /> {AMENAZA_LABEL[a]}: qué hacer
                  </h3>
                  <ol>
                    {RECOMENDACIONES[a].map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ol>
                  <p className="pub-si-pasa">
                    <b>Si pasa:</b> {SI_PASA[a]}
                  </p>
                </div>
              ))}

              <div className="pub-123">
                Emergencias: <b>123</b>
              </div>

              <div className="pub-alcaldia">
                <h3>Lo que hará la Alcaldía</h3>
                {barrio.zonas.map((z) => (
                  <p key={z.barrio}>
                    <span className="chip" style={{ background: MEDIDA_COLOR[z.medida] }}>
                      {MEDIDA_LABEL[z.medida]}
                    </span>{' '}
                    {QUE_HARA[z.medida]}
                  </p>
                ))}
              </div>

              <details className="pub-mas">
                <summary>Más información</summary>
                <div className="pub-stats">
                  <div>
                    <b>{barrio.n}</b>
                    <span>viviendas en zona de amenaza</span>
                  </div>
                  <div>
                    <b>{barrio.personas.toLocaleString('es-CO')}</b>
                    <span>personas</span>
                  </div>
                  <div>
                    <b style={{ color: NIVEL_COLOR.critico }}>{barrio.niveles.critico}</b>
                    <span>en riesgo crítico</span>
                  </div>
                </div>
                <BarraNiveles niveles={barrio.niveles} total={barrio.n} />
                {barrio.amenazas.map((a) => (
                  <p key={a} className="small">
                    <b>{AMENAZA_LABEL[a]}.</b> {QUE_PASA[a]}
                  </p>
                ))}
                <ul className="pub-hechos small">
                  {barrio.amenazaAlta > 0 && (
                    <li>
                      {barrio.amenazaAlta} de {barrio.n} viviendas están en amenaza alta.
                    </li>
                  )}
                  {barrio.cercaCauce > 0 && <li>{barrio.cercaCauce} viviendas están a menos de 80 m del cauce.</li>}
                  {barrio.pendienteMedia > 0 && <li>Pendiente media del terreno: {Math.round(barrio.pendienteMedia)} %.</li>}
                  {barrio.informales > 0 && <li>{Math.round((barrio.informales / barrio.n) * 100)} % de las viviendas son informales.</li>}
                  {evBarrio && evBarrio.n > 0 && (
                    <li>
                      {evBarrio.n} emergencias desde 2015, con {evBarrio.viviendas} viviendas y {protegido(evBarrio.personas)} personas afectadas.
                    </li>
                  )}
                  {(barrio.menores5 > 0 || barrio.mayores > 0 || barrio.discapacidad > 0) && (
                    <li>
                      Viven aquí {protegido(barrio.menores5)} niños menores de 5, {protegido(barrio.mayores)} adultos mayores y {protegido(barrio.discapacidad)} personas con discapacidad.
                    </li>
                  )}
                </ul>
                {barrio.zonas.map((z) => {
                  const u = umbral(z)
                  return u != null ? (
                    <p key={z.barrio} className="small muted">
                      Alerta de lluvia en {z.barrio}: más de {u} mm en una hora.
                    </p>
                  ) : null
                })}
                {onVerEnMapa && (
                  <button className="btn" onClick={() => onVerEnMapa(barrio.clave)}>
                    <Icono n="pin" size={14} /> Ver en el mapa
                  </button>
                )}
                <p className="small muted pub-privacidad">Cifras por barrio del sample oficial del reto (datos sintéticos). Sin viviendas ni datos de hogares (Ley 1581 de 2012).</p>
              </details>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
