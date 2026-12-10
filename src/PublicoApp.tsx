import { useEffect, useMemo, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import { AMENAZAS, AMENAZA_LABEL, NIVEL_LABEL, type Amenaza, type Inmueble, type Nivel } from './data/schema'
import { cargarDatos } from './data/adapter'
import { evaluar, soloMonitoreo, type Zona } from './model/prioritize'
import { PESOS_DEFAULT } from './model/risk'
import MapView, { type VistaMapa } from './components/Map'
import { COLOR_AMENAZA, Icono } from './components/iconos'
import { plural } from './components/plural'
import { calcularAlertas } from './model/alertas'
import { cargarClima, climatologia, derivar, type Derivados } from './model/clima'
import { resolverClima } from './components/ClimaPanel'
import { barrioCercano, cargarReportes, guardarReportes, TIPO_REPORTE_LABEL, type Reporte, type TipoReporte } from './data/reportes'

const CONSEJO: Record<Nivel, string> = {
  critico: 'Riesgo muy alto. Evita quedarte en zonas inundables o de ladera en lluvias fuertes y sigue las indicaciones de las autoridades.',
  alto: 'Riesgo alto. Prepara una ruta de salida, protege documentos y mantente atento a avisos oficiales.',
  medio: 'Riesgo medio. Mantén limpios desagües y puntos de agua, y reporta cualquier novedad en tu sector.',
  bajo: 'Riesgo bajo. Aun así, en temporada de lluvias conviene estar informado y reportar emergencias.',
}

const ORDEN: Nivel[] = ['critico', 'alto', 'medio', 'bajo']

export default function PublicoApp() {
  const [data, setData] = useState<Inmueble[]>([])
  const [fuente, setFuente] = useState<'cargando' | 'real' | 'semilla' | 'archivo'>('cargando')
  const [barrios, setBarrios] = useState<FeatureCollection | null>(null)
  const [climaD, setClimaD] = useState<Derivados | null>(null)
  const [filtro, setFiltro] = useState<'todas' | Exclude<Amenaza, 'ninguna'>>('todas')
  const [buscar, setBuscar] = useState('')
  const [zonaSel, setZonaSel] = useState<string | null>(null)
  const [inmSel, setInmSel] = useState<string | null>(null)
  const [vista, setVista] = useState<VistaMapa>('riesgo')
  const [modoReporte, setModoReporte] = useState(false)
  const [pendiente, setPendiente] = useState<{ lon: number; lat: number; barrio: string } | null>(null)
  const [tipoRep, setTipoRep] = useState<TipoReporte>('arroyo')
  const [textoRep, setTextoRep] = useState('')
  const [reportes, setReportes] = useState<Reporte[]>(() => cargarReportes())

  useEffect(() => { guardarReportes(reportes) }, [reportes])
  useEffect(() => {
    cargarDatos().then(({ data, fuente }) => {
      setData(data); setFuente(fuente)
      if (fuente === 'real')
        fetch('/data/real/barrios.geojson').then((r) => (r.ok ? r.json() : null)).then((g) => g?.features && setBarrios(g)).catch(() => undefined)
    })
    cargarClima().then((s) => s && setClimaD(derivar(s)))
  }, [])

  const clim = useMemo(() => (climaD ? climatologia(climaD) : []), [climaD])
  const clima = useMemo(() => resolverClima(climaD, clim, { tipo: 'base' }).mult, [climaD, clim])
  const amenazas = useMemo(() => new Set<Amenaza>(filtro === 'todas' ? AMENAZAS : [filtro]), [filtro])
  const r = useMemo(() => evaluar(data, { pesos: PESOS_DEFAULT, amenazas, clima, vulnerabilidad: 'relativa', presupuesto: 0 }), [data, amenazas, clima])
  const alertas = useMemo(() => (clima ? calcularAlertas(r.zonas, clima) : []), [r.zonas, clima])
  const zonas = useMemo(() => [...r.zonas].sort((a, b) => b.scoreMedio - a.scoreMedio), [r.zonas])

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    return zonas.filter((z) => !q || z.barrio.toLowerCase().includes(q) || z.localidad.toLowerCase().includes(q)).slice(0, 30)
  }, [zonas, buscar])

  const zona = zonas.find((z) => z.barrio === zonaSel) ?? null
  const nivelZona: Nivel = zona ? (zona.niveles.critico > 0 ? 'critico' : zona.niveles.alto > 0 ? 'alto' : zona.niveles.medio > 0 ? 'medio' : 'bajo') : 'bajo'
  const inm = inmSel ? r.inmuebles.find((i) => i.id === inmSel) ?? null : null
  const enAlerta = alertas.map((a) => ({ barrio: a.barrio, nivel: a.nivel }))

  function elegirZona(b: string | null, id: string | null = null) {
    setZonaSel(b); setInmSel(id)
    if (!b) return
    setTimeout(() => document.querySelector('.publico-detalle')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30)
  }

  function marcarReporte(lon: number, lat: number) {
    setPendiente({ lon, lat, barrio: barrioCercano(r.inmuebles, lon, lat) })
    setModoReporte(false)
  }
  function guardarReporte() {
    if (!pendiente) return
    const rep: Reporte = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, tipo: tipoRep, texto: textoRep.trim().slice(0, 200), barrio: pendiente.barrio, lon: pendiente.lon, lat: pendiente.lat, ts: new Date().toISOString() }
    setReportes((rs) => [rep, ...rs]); setPendiente(null); setTextoRep(''); setTipoRep('arroyo')
  }

  const conteo = (n: Nivel) => zonas.filter((z) => (n === 'critico' ? z.niveles.critico > 0 : n === 'alto' ? z.niveles.critico === 0 && z.niveles.alto > 0 : n === 'medio' ? z.niveles.critico === 0 && z.niveles.alto === 0 && z.niveles.medio > 0 : z.niveles.critico === 0 && z.niveles.alto === 0 && z.niveles.medio === 0)).length

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <img className="logo" src="/logo-dorado.png" alt="" />
          <div>
            <h1>Barranquilla Previene <span className="badge">Público</span></h1>
            <p className="tagline">Consulta el riesgo de tu barrio y sabe cómo prepararte.</p>
          </div>
        </div>
        <div className="header-meta">
          <a className="btn-link" href="/">Ir a planeación</a>
          <span className={`pill fuente ${fuente}`}>{fuente === 'real' ? 'Datos oficiales' : fuente === 'semilla' ? 'Datos de ejemplo' : 'Cargando…'}</span>
        </div>
      </header>

      <section className="publico-hero card">
        <div>
          <div className="eyebrow"><span className="qn">i</span> Información para la ciudadanía</div>
          <h2 className="publico-title">Conoce el riesgo en tu barrio</h2>
          <p className="muted">Esta vista muestra zonas con mayor exposición a inundación, deslizamiento o incendio. Es informativa y no reemplaza los avisos oficiales.</p>
        </div>
        <div className="publico-resumen">
          {ORDEN.map((n) => (
            <div key={n} className="publico-resumen-item">
              <b>{conteo(n)}</b>
              <span className={`lv ${n}`}>{NIVEL_LABEL[n]}</span>
              <small className="muted">zonas</small>
            </div>
          ))}
        </div>
      </section>

      <div className="main publico-main">
        <div className="left-col">
          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="eyebrow"><span className="qn">1</span> Busca tu barrio</div>
            <input className="buscar" type="search" placeholder="Escribe el nombre del barrio…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
            <div className="seg cuatro" role="group" aria-label="Amenaza">
              {(['todas', ...AMENAZAS] as const).map((a) => (
                <button key={a} className={filtro === a ? 'on' : ''} onClick={() => setFiltro(a as any)}>
                  {a === 'todas' ? 'Todas' : a === 'inundacion' ? 'Inundación' : a === 'deslizamiento' ? 'Deslizamiento' : 'Incendio'}
                </button>
              ))}
            </div>
            <ol className="ranking">
              {visibles.map((z) => {
                const n: Nivel = z.niveles.critico > 0 ? 'critico' : z.niveles.alto > 0 ? 'alto' : z.niveles.medio > 0 ? 'medio' : 'bajo'
                return (
                  <li key={z.barrio} className={z.barrio === zonaSel ? 'sel' : ''} onClick={() => elegirZona(z.barrio)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && elegirZona(z.barrio)}>
                    <span className="orden" style={{ color: 'var(--muted)' }}>•</span>
                    <span className="nombre">{z.barrio}<small>{z.localidad}</small></span>
                    <span className={`chip nivel-chip ${n}`}>{NIVEL_LABEL[n]}</span>
                  </li>
                )
              })}
              {!visibles.length && <li className="muted small">No se encontró ese barrio.</li>}
            </ol>
          </div>

          <div className="card publico-detalle" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="eyebrow"><span className="qn">2</span> Qué significa para ti</div>
            {zona ? (
              <>
                <div className="row between" style={{ gap: 8, alignItems: 'flex-start' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 20 }}>{zona.barrio}</h3>
                    <div className="muted small">{zona.localidad} · {AMENAZA_LABEL[zona.amenazaDominante]}</div>
                  </div>
                  <span className={`chip nivel-chip ${nivelZona}`}>{NIVEL_LABEL[nivelZona]}</span>
                </div>
                <p style={{ margin: 0, lineHeight: 1.5 }}>{CONSEJO[nivelZona]}</p>
                <div className="publico-stats">
                  <div><b>{zona.personasExpuestas.toLocaleString('es-CO')}</b><span>personas expuestas</span></div>
                  <div><b>{zona.expuestos.toLocaleString('es-CO')}</b><span>{r.totales.inmuebles === data.length ? 'inmuebles/manzanas' : 'registros'}</span></div>
                  <div><b>{zona.niveles.critico.toLocaleString('es-CO')}</b><span>críticos</span></div>
                </div>
                <div className="small muted">Medida sugerida por planeación: <b style={{ color: 'var(--text)' }}>{soloMonitoreo(zona) ? 'Vigilar / monitoreo' : zona.medida === 'reubicar' ? 'Reubicación (gestión institucional)' : zona.medida === 'mitigar' ? 'Obra de mitigación' : 'Comunicación y preparación'}</b>. La decisión final la toman las autoridades.</div>
                {enAlerta.find((a) => a.barrio === zona.barrio) && <div className="tag" style={{ alignSelf: 'flex-start' }}>⚠ Alerta climática activa</div>}
              </>
            ) : (
              <p className="muted" style={{ margin: 0 }}>Selecciona un barrio en la lista o en el mapa para ver su nivel de riesgo y recomendaciones.</p>
            )}
          </div>

          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="eyebrow"><span className="qn">3</span> Cómo reportar</div>
            <p className="small muted" style={{ margin: 0 }}>Si ves un arroyo, deslizamiento, quema o punto crítico, usa el botón “Reportar” sobre el mapa. Tu reporte queda guardado en este navegador como demostración.</p>
            <div className="row gap">
              <button className={`btn-mapa ${modoReporte ? 'activo' : ''}`} onClick={() => { setModoReporte((m) => !m); setPendiente(null) }}>
                <Icono n="pin" size={15} /> {modoReporte ? 'Toca el mapa…' : `Reportar${reportes.length ? ` (${reportes.length})` : ''}`}
              </button>
              <a className="btn-link" href="/">Ver versión técnica</a>
            </div>
          </div>
        </div>

        <div className="map-wrap">
          <MapView
            inmuebles={r.inmuebles}
            zonas={r.zonas}
            barrios={barrios}
            despues={false}
            zonaSel={zonaSel}
            inmuebleSel={inmSel}
            onSelect={(b, id) => elegirZona(b, id)}
            alerta={enAlerta}
            reportes={reportes}
            modoReporte={modoReporte}
            onReportar={marcarReporte}
            vista={vista}
          />
          <div className="acciones-mapa">
            <div className="vista-mapa" role="group" aria-label="Cómo ver el mapa">
              <div className="seg-mapa">
                <span className="muted">Colorear por</span>
                {([['riesgo', 'Riesgo'], ['amenaza', 'Amenaza']] as const).map(([v, l]) => (
                  <button key={v} className={vista === v ? 'on' : ''} onClick={() => setVista(v)} aria-pressed={vista === v}>{l}</button>
                ))}
              </div>
            </div>
          </div>
          {pendiente && (
            <div className="reporte-form card">
              <div className="row between">
                <b>Nuevo reporte ciudadano</b>
                <button className="close" onClick={() => setPendiente(null)} aria-label="Cancelar">×</button>
              </div>
              <span className="small muted">Cerca de {pendiente.barrio || 'este punto'}</span>
              <div className="tipos">
                {(Object.keys(TIPO_REPORTE_LABEL) as TipoReporte[]).map((t) => (
                  <button key={t} className={`pill con-icono ${tipoRep === t ? 'on' : ''}`} onClick={() => setTipoRep(t)}>
                    <Icono n={t === 'arroyo' ? 'gota' : t === 'deslizamiento' ? 'deslizamiento' : t === 'quema' ? 'incendio' : 'pin'} size={14} />
                    {TIPO_REPORTE_LABEL[t]}
                  </button>
                ))}
              </div>
              <input className="buscar" placeholder="Qué está pasando (opcional)" maxLength={200} value={textoRep} onChange={(e) => setTextoRep(e.target.value)} />
              <button className="run" onClick={guardarReporte}>Enviar reporte</button>
              <span className="small muted">Demostración: se guarda solo en este navegador.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
