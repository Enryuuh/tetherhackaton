import { Fragment, useEffect, useMemo, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import { AMENAZAS, AMENAZA_LABEL, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_LABEL, type Amenaza, type Inmueble, type Medida } from './data/schema'
import { cargarArchivo, cargarDatos } from './data/adapter'
import { evaluar, soloMonitoreo, type ResultadoPlan, type Zona } from './model/prioritize'
import { PESOS_DEFAULT } from './model/risk'
import { COSTO_UNITARIO, REDUCCION_AMENAZA_MITIGAR, REDUCCION_REUBICAR, REDUCCION_VS_COMUNICAR } from './model/measures'
import MapView, { type VistaMapa } from './components/Map'
import { plural } from './components/plural'
import KeyAnswers from './components/KeyAnswers'
import ZonePanel from './components/ZonePanel'
import ClimaPanel, { peorAguacero, resolverClima, type ModoClima } from './components/ClimaPanel'
import AlertasPanel from './components/AlertasPanel'
import QuienPaga from './components/QuienPaga'
import { financiar } from './model/financiamiento'
import { calcularAlertas } from './model/alertas'
import { barrioCercano, cargarReportes, guardarReportes, TIPO_REPORTE_LABEL, type Reporte, type TipoReporte } from './data/reportes'
import { cargarClima, climatologia, derivar, type Derivados } from './model/clima'
import { fmtCOP } from './components/format'
import { COLOR_AMENAZA, COLOR_REPORTE, GLIFO_REPORTE, Icono, Insignia } from './components/iconos'

type FiltroAmenaza = 'todas' | Exclude<Amenaza, 'ninguna'>
const CORTO: Record<Exclude<Amenaza, 'ninguna'>, string> = { inundacion: 'Inundación', deslizamiento: 'Deslizamiento', incendio: 'Incendio' }

function exportarCSV(r: ResultadoPlan) {
  const cab = ['orden', 'barrio', 'localidad', 'medida', 'en_plan', 'amenaza', 'expuestos', 'personas_expuestas', 'criticos_antes', 'criticos_despues', 'riesgo_medio_antes', 'riesgo_medio_despues', 'costo_millones', 'hogares_reubicados', 'razon']
  const filas = r.zonas.map((z) =>
    [z.orden, z.barrio, z.localidad, z.medida, z.enPlan ? 'si' : 'no', z.amenazaDominante, z.expuestos, z.personasExpuestas, z.niveles.critico, z.nivelesDespues.critico, z.scoreMedio.toFixed(1), z.scoreMedioDespues.toFixed(1), z.costo.toFixed(0), z.reubicados, `"${z.razon.replace(/"/g, "'")}"`].join(','),
  )
  const blob = new Blob(['﻿' + [cab.join(','), ...filas].join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'plan-barranquilla-previene.csv'
  a.click()
}

/** Zonas que consumen presupuesto (vigilar sin críticos no cuesta nada al plan). */
const cuesta = (z: Zona) => !soloMonitoreo(z)

export default function App() {
  const [data, setData] = useState<Inmueble[]>([])
  const [fuente, setFuente] = useState<'cargando' | 'real' | 'semilla' | 'archivo'>('cargando')
  const [archivo, setArchivo] = useState('')
  const [barrios, setBarrios] = useState<FeatureCollection | null>(null)
  const [fisica, setFisica] = useState(PESOS_DEFAULT.fisica)
  const [pct, setPct] = useState(25)
  const [filtro, setFiltro] = useState<FiltroAmenaza>('todas')
  const [despues, setDespues] = useState(false)
  const [zonaSel, setZonaSel] = useState<string | null>(null)
  const [inmSel, setInmSel] = useState<string | null>(null)
  const [climaD, setClimaD] = useState<Derivados | null>(null)
  const [modoClima, setModoClima] = useState<ModoClima>({ tipo: 'base' })
  const [buscar, setBuscar] = useState('')
  const [localidad, setLocalidad] = useState('')
  const [listaAbierta, setListaAbierta] = useState(false)
  const [verAlertas, setVerAlertas] = useState(false)
  // En el celular y en el proyector (720 px de alto) la leyenda arranca plegada para dejar ver la ciudad entera
  const [movil] = useState(() => window.matchMedia('(max-width: 900px), (max-height: 760px)').matches)
  // Cómo se ve el mapa: color de los puntos y vista 3D por barrio
  const [vista, setVista] = useState<VistaMapa>('riesgo')
  const [tresD, setTresD] = useState(false)
  const [modoReporte, setModoReporte] = useState(false)
  const [pendiente, setPendiente] = useState<{ lon: number; lat: number; barrio: string } | null>(null)
  const [tipoRep, setTipoRep] = useState<TipoReporte>('arroyo')
  const [textoRep, setTextoRep] = useState('')
  const [reportes, setReportes] = useState<Reporte[]>(() => cargarReportes())
  useEffect(() => guardarReportes(reportes), [reportes])

  useEffect(() => {
    cargarDatos().then(({ data, fuente }) => {
      setData(data)
      setFuente(fuente)
      if (fuente === 'real')
        fetch('/data/real/barrios.geojson')
          .then((r) => (r.ok ? r.json() : null))
          .then((g) => g?.features && setBarrios(g))
          .catch(() => undefined)
    })
    cargarClima().then((s) => s && setClimaD(derivar(s)))
  }, [])

  const pesos = useMemo(() => ({ fisica }), [fisica])
  const amenazas = useMemo(() => new Set<Amenaza>(AMENAZAS), [])
  const clim = useMemo(() => (climaD ? climatologia(climaD) : []), [climaD])
  const climaRes = useMemo(() => resolverClima(climaD, clim, modoClima), [climaD, clim, modoClima])
  const clima = climaRes.mult
  const base = { pesos, amenazas, clima, vulnerabilidad: 'relativa' as const }
  const costoTotal = useMemo(
    () => evaluar(data, { ...base, presupuesto: Infinity }).totales.costoPlan,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, pesos, amenazas, clima],
  )
  // Al cargar un dataset: si el 25 % no financia ni la primera zona, arrancar en el primer atajo que sí
  const primeraZona = useMemo(() => {
    const zs = evaluar(data, { ...base, presupuesto: Infinity }).zonas
    return zs.length ? Math.min(...zs.filter((z) => z.orden === 1).map((z) => z.costo)) : 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  useEffect(() => {
    if (!costoTotal || !primeraZona) return
    setPct((p) => (p === 25 && (costoTotal * 25) / 100 < primeraZona ? ([50, 100].find((x) => (costoTotal * x) / 100 >= primeraZona) ?? 100) : p))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  const presupuesto = (costoTotal * pct) / 100
  const r = useMemo(
    () => evaluar(data, { ...base, presupuesto }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, pesos, presupuesto, amenazas, clima],
  )
  const t = r.totales
  const zona = r.zonas.find((z) => z.barrio === zonaSel) ?? null
  const inmueble = r.inmuebles.find((e) => e.inmueble.id === inmSel) ?? null

  const unidad = fuente === 'real' ? 'manzanas' : 'inmuebles'
  const fem = unidad === 'manzanas'
  const conteoAmenaza = useMemo(() => {
    const c: Record<string, number> = { todas: 0 }
    for (const i of data)
      if (i.amenaza_tipo !== 'ninguna') {
        c[i.amenaza_tipo] = (c[i.amenaza_tipo] ?? 0) + 1
        c.todas++
      }
    return c
  }, [data])
  const localidades = useMemo(() => [...new Set(r.zonas.map((z) => z.localidad))].filter(Boolean).sort(), [r.zonas])
  const siguiente = r.zonas.find((z) => !z.enPlan && cuesta(z))
  const corte = siguiente?.orden ?? Infinity
  const q = buscar.trim().toLowerCase()
  const visibles = r.zonas.filter((z) => (!q || z.barrio.toLowerCase().includes(q)) && (!localidad || z.localidad === localidad))
  const criticosAtendidos = r.zonas.filter((z) => z.enPlan).reduce((a, z) => a + z.niveles.critico, 0)

  const elegirZona = (b: string | null, id: string | null = null) => (setZonaSel(b), setInmSel(id))

  const fin = useMemo(() => financiar(r), [r])
  const alertas = useMemo(() => calcularAlertas(r, clima, modoClima.tipo === 'base' ? '' : climaRes.titulo), [r, clima, modoClima.tipo, climaRes.titulo])
  const enAlerta = useMemo(() => {
    const m = new Map<string, 'naranja' | 'roja'>()
    for (const a of alertas) for (const b of a.barrios) if (m.get(b.barrio) !== 'roja') m.set(b.barrio, a.nivel)
    return [...m].map(([barrio, nivel]) => ({ barrio, nivel }))
  }, [alertas])
  const personasAlerta = alertas.reduce((a, x) => a + x.personas, 0)

  const marcarReporte = (lon: number, lat: number) => {
    setPendiente({ lon, lat, barrio: barrioCercano(lon, lat, data.map((i) => ({ lon: i.lon, lat: i.lat, barrio: i.barrio }))) })
    setModoReporte(false)
  }
  const guardarReporte = () => {
    if (!pendiente) return
    const nuevo: Reporte = { id: `R-${Date.now().toString(36)}`, ...pendiente, tipo: tipoRep, texto: textoRep.trim().slice(0, 200), fecha: new Date().toISOString() }
    setReportes((rs) => [nuevo, ...rs])
    setPendiente(null)
    setTextoRep('')
  }
  const reportesZona = zona ? reportes.filter((x) => x.barrio === zona.barrio) : []

  const subir = async (f: File | undefined) => {
    if (!f) return
    try {
      const d = await cargarArchivo(f)
      if (!d.length) throw new Error('sin filas válidas')
      setData(d)
      setFuente('archivo')
      setArchivo(f.name)
      setBarrios(null)
      elegirZona(null)
    } catch (e) {
      alert(`No se pudo leer el archivo: ${(e as Error).message}`)
    }
  }

  const textoFuente =
    fuente === 'cargando'
      ? 'Cargando datos…'
      : fuente === 'real'
        ? `Datos reales: ${data.length.toLocaleString('es-CO')} manzanas del censo DANE 2018 en ${r.zonas.length} barrios`
        : fuente === 'archivo'
          ? `Archivo ${archivo}: ${data.length.toLocaleString('es-CO')} inmuebles`
          : `Datos semilla sintéticos de demostración: ${data.length.toLocaleString('es-CO')} inmuebles`

  const soloMapa = new URLSearchParams(window.location.search).get('solo') === 'mapa'

  return (
    <div className={soloMapa ? 'app solo-mapa' : 'app'}>
      <header className="top-bar">
        <div className="marca">
          <svg className="marca-logo" viewBox="0 0 40 40" aria-hidden="true">
            <rect x="1" y="1" width="38" height="38" rx="5" />
            <path d="M6 27c5-6 9-12 14-12s7 4 14 2" />
            <path d="M6 33c6-4 10-8 15-8s8 3 13 2" />
            <path d="M24 6c2.6 3.4 4 5.6 4 7.4a4 4 0 0 1-8 0c0-1.8 1.4-4 4-7.4z" className="gota" />
          </svg>
          <div>
            <h1>Barranquilla Previene</h1>
            <div className="brand">Plan de prevención por zona para el reto Tether Caribe Hack</div>
          </div>
        </div>
        <div className="fuente row gap">
          <a className="btn-link" href="/publico.html">Vista pública</a>
          <span className={`dot ${fuente === 'semilla' ? 'aviso' : ''}`} /> {textoFuente}
          {clima && <span className="tag">{climaRes.titulo}</span>}
        </div>
      </header>

      <div className="main">
      <details className="drawer-left" open>
        <summary className="drawer-toggle">☰ Barrios</summary>
        <div className="left-col">
        <aside className="side card">
          <details className="panel paso grow compacto" open>
            <summary>Barrios</summary>
            <div className="row between">
              <h3>Barrios por prioridad</h3>
              <button className="btn" onClick={() => exportarCSV(r)} title="Descargar el plan completo">
                ⬇ CSV
              </button>
            </div>
            <div className="mini-resumen">
              <div className="small muted" style={{marginBottom:6}}>Primero atiende estas zonas:</div>
              {[...r.zonas].sort((a,b)=>a.orden-b.orden).slice(0,3).map((z)=> (
                <button key={z.barrio} className="mini-zona" onClick={() => elegirZona(z.barrio)}>
                  <span className="orden">{z.orden}</span>
                  <span className="nombre"><b>{z.barrio}</b> <span className="muted">· {AMENAZA_LABEL[z.amenazaDominante]}</span></span>
                  <span className="chip con-icono" style={{ background: MEDIDA_COLOR[z.medida] }}><Icono n={z.medida} size={11} grosor={2.4} />{MEDIDA_LABEL[z.medida]}</span>
                </button>
              ))}
            </div>
            <div className="row gap">
              <input className="buscar" type="search" placeholder="Buscar barrio…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
              {localidades.length > 1 && (
                <select className="buscar" value={localidad} onChange={(e) => setLocalidad(e.target.value)} aria-label="Localidad">
                  <option value="">Todas las localidades</option>
                  {localidades.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              )}
            </div>
            <ol className="ranking">
              {visibles.map((z, k) => (
                <Fragment key={z.barrio}>
                  {z.orden >= corte && (k === 0 ? true : visibles[k - 1].orden < corte) && (
                    <li className="corte" aria-hidden>
                      Hasta aquí alcanza el presupuesto
                    </li>
                  )}
                  <li
                    className={(z.barrio === zonaSel ? 'sel' : '') + ' ' + (z.enPlan || !cuesta(z) ? '' : 'fuera')}
                    onClick={() => elegirZona(z.barrio)}
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && elegirZona(z.barrio)}
                  >
                    <span className="orden">{z.orden}</span>
                    <span className="nombre">
                      {z.barrio}
                      <small>{z.localidad}</small>
                    </span>
                    <span className="chip con-icono" style={{ background: MEDIDA_COLOR[z.medida] }}>
                      <Icono n={z.medida} size={12} grosor={2.6} />
                      {MEDIDA_LABEL[z.medida]}
                    </span>
                    <span className="crit" title={fem ? 'Manzanas críticas' : 'Inmuebles críticos'}>
                      {z.niveles.critico || ''}
                    </span>
                  </li>
                </Fragment>
              ))}
              {!visibles.length && <li className="muted small">Ningún barrio coincide.</li>}
            </ol>
          </details>



        </aside>
        </div>
      </details>

<div className="map-wrap">
          <MapView
            inmuebles={r.inmuebles}
            zonas={r.zonas}
            barrios={barrios}
            despues={despues}
            zonaSel={zonaSel}
            inmuebleSel={inmSel}
            onSelect={(b, id) => elegirZona(b, id)}
            alerta={enAlerta}
            reportes={reportes}
            modoReporte={modoReporte}
            onReportar={marcarReporte}
            vista={vista}
            tresD={tresD}
          />
          {soloMapa && (
            <div className={`barrios-lista${listaAbierta ? '' : ' plegada'}`}>
              <button
                type="button"
                className="barrios-toggle"
                aria-expanded={listaAbierta}
                onClick={() => setListaAbierta((v) => !v)}
              >
                Barrios{zonaSel ? ` · ${zonaSel}` : ''} <span aria-hidden="true">{listaAbierta ? '▾' : '▸'}</span>
              </button>
              {listaAbierta && (
                <>
              <input
                className="buscar"
                type="search"
                placeholder="Buscar barrio…"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
                aria-label="Buscar barrio"
              />
              {localidades.length > 1 && (
                <select className="buscar" value={localidad} onChange={(e) => setLocalidad(e.target.value)} aria-label="Localidad">
                  <option value="">Todas las localidades</option>
                  {localidades.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
              <ol className="ranking">
                {visibles.map((z) => (
                  <li
                    key={z.barrio}
                    className={`${z.barrio === zonaSel ? 'sel' : ''} ${z.enPlan || !cuesta(z) ? '' : 'fuera'}`}
                    onClick={() => elegirZona(z.barrio)}
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && elegirZona(z.barrio)}
                  >
                    <span className="orden">{z.orden}</span>
                    <span className="nombre">
                      {z.barrio}
                      <small>{z.localidad}</small>
                    </span>
                    <span className="chip con-icono" style={{ background: MEDIDA_COLOR[z.medida] }}>
                      <Icono n={z.medida} size={12} grosor={2.6} />
                      {MEDIDA_LABEL[z.medida]}
                    </span>
                    <span className="crit" title={fem ? 'Manzanas críticas' : 'Inmuebles críticos'}>
                      {z.niveles.critico || ''}
                    </span>
                  </li>
                ))}
                {!visibles.length && <li className="muted small">Ningún barrio coincide.</li>}
              </ol>
                </>
              )}
            </div>
          )}
          <div className="acciones-mapa">
            <button className={`run ${despues ? 'on' : ''}`} onClick={() => setDespues((d) => !d)}>
              {despues ? '↺ Ver situación actual' : '▶ Ejecutar plan'}
            </button>
            <button className={`btn-mapa ${alertas.length ? 'alarma' : ''} ${verAlertas ? 'activo' : ''}`} onClick={() => setVerAlertas((v) => !v)}>
              <Icono n="campana" size={15} /> Alertas{alertas.length ? ` · ${personasAlerta.toLocaleString('es-CO')} personas` : ''}
            </button>
            <button className={`btn-mapa ${modoReporte ? 'activo' : ''}`} onClick={() => (setModoReporte((m) => !m), setPendiente(null))}>
              <Icono n="pin" size={15} /> {modoReporte ? 'Toca el mapa…' : `Reportar${reportes.length ? ` (${reportes.length})` : ''}`}
            </button>
          </div>
          {!verAlertas && (
            <div className="vista-mapa" role="group" aria-label="Cómo ver el mapa">
              <div className="seg-mapa">
                <span className="muted">Colorear por</span>
                {(
                  [
                    ['riesgo', 'Riesgo'],
                    ['amenaza', 'Amenaza'],
                    ['medida', 'Medida'],
                  ] as const
                ).map(([v, l]) => (
                  <button key={v} className={vista === v ? 'on' : ''} onClick={() => setVista(v)} aria-pressed={vista === v} disabled={tresD}>
                    {l}
                  </button>
                ))}
              </div>
              <button className={`btn-mapa btn-3d ${tresD ? 'activo' : ''}`} onClick={() => setTresD((t) => !t)} aria-pressed={tresD}>
                <Icono n="edificios" size={15} /> {tresD ? 'Vista plana' : 'Vista 3D'}
              </button>
            </div>
          )}
          {verAlertas && (
            <AlertasPanel
              alertas={alertas}
              climaActivo={!!clima}
              titulo={climaRes.titulo}
              detalle={climaRes.detalle}
              onSimular={climaD ? () => setModoClima({ tipo: 'fecha', fecha: peorAguacero(climaD) }) : undefined}
              onZona={(b) => elegirZona(b)}
              onCerrar={() => setVerAlertas(false)}
            />
          )}
          {pendiente && (
            <div className="reporte-form card">
              <div className="row between">
                <b>Nuevo reporte ciudadano</b>
                <button className="close" onClick={() => setPendiente(null)} aria-label="Cancelar">
                  ×
                </button>
              </div>
              <span className="small muted">Cerca de {pendiente.barrio || 'este punto'}</span>
              <div className="tipos">
                {(Object.keys(TIPO_REPORTE_LABEL) as TipoReporte[]).map((t) => (
                  <button key={t} className={`pill con-icono ${tipoRep === t ? 'on' : ''}`} onClick={() => setTipoRep(t)}>
                    <Icono n={GLIFO_REPORTE[t]} size={14} />
                    {TIPO_REPORTE_LABEL[t]}
                  </button>
                ))}
              </div>
              <input className="buscar" placeholder="Qué está pasando (opcional)" maxLength={200} value={textoRep} onChange={(e) => setTextoRep(e.target.value)} />
              <button className="run" onClick={guardarReporte}>
                Enviar reporte
              </button>
              <span className="small muted">Demostración: se guarda solo en este navegador. No cambia el puntaje; marca la zona para inspección.</span>
            </div>
          )}
          {/* Con el panel de zona, de alertas o el reporte abierto, o en 3D, la leyenda se pliega para no tapar el mapa */}
          <details className={`leyenda card ${zona ? 'con-panel' : ''}`} open={!zona && !verAlertas && !pendiente && !movil && !tresD}>
            <summary>
              <b>{despues ? 'Después del plan' : 'Situación actual'}</b>
              <span className="muted">Leyenda</span>
            </summary>
            <div className="ley-cuerpo">
              <div className="ley-grupo">
                <span className="ley-t">Riesgo</span>
                {(['critico', 'alto', 'medio', 'bajo'] as const).map((n) => (
                  <span key={n} className={`lv ${n}`}>
                    {NIVEL_LABEL[n]}
                  </span>
                ))}
                <span className="lv sin">Sin amenaza</span>
                {barrios && <span className="lv nodata">Sin datos</span>}
              </div>
              <div className="ley-grupo">
                <span className="ley-t">{vista === 'medida' && !tresD ? 'Medida (da el color)' : 'Medida'}</span>
                {(Object.keys(MEDIDA_LABEL) as Medida[]).map((m) => (
                  <span key={m} className="ley-i">
                    <Insignia n={m} fondo={MEDIDA_COLOR[m]} size={18} />
                    {MEDIDA_LABEL[m]}
                  </span>
                ))}
              </div>
              <div className="ley-grupo">
                <span className="ley-t">{vista === 'amenaza' && !tresD ? 'Amenaza (da el color)' : 'Amenaza'}</span>
                {AMENAZAS.map((a) => (
                  <span key={a} className="ley-i">
                    <Icono n={a} size={15} color={COLOR_AMENAZA[a]} grosor={2.4} />
                    {AMENAZA_LABEL[a]}
                  </span>
                ))}
                <span className="ley-i" title="Zonas de amenaza por inundación del POT de Barranquilla (Decreto 0893 de 2024, capa U-11). Tono más oscuro: amenaza alta, más de 3 m de lámina de agua.">
                  <i className="ley-inund-pot" />
                  Zonas que se inundan (POT)
                </span>
                <span className="ley-i" title="Zonificación por influencia de arroyos del Distrito de Barranquilla (servicio riesgos/influencia): zona de arroyos que aún no están canalizados.">
                  <i className="ley-sin-canalizar" />
                  Arroyo sin canalizar
                </span>
                <span className="ley-i">
                  <i className="ley-arroyo" />
                  Arroyos y caños (OSM)
                </span>
              </div>
              {(despues || enAlerta.length > 0 || reportes.length > 0) && (
                <div className="ley-grupo">
                  {despues && <span className="lv bajo-ring">Crítico que baja de nivel</span>}
                  {enAlerta.length > 0 && (
                    <span className="ley-i">
                      <Icono n="alerta" size={15} color="#ef4444" grosor={2.4} />
                      Barrio en alerta
                    </span>
                  )}
                  {reportes.length > 0 && (
                    <span className="ley-i">
                      <Icono n="pin" size={15} color={COLOR_REPORTE} grosor={2.4} />
                      Reporte ciudadano
                    </span>
                  )}
                </div>
              )}
              <span className="muted ley-nota">
                {tresD
                  ? 'Altura: cuánta gente hay en riesgo en el barrio (más personas y más riesgo, columna más alta) · color: riesgo promedio · al ejecutar el plan, las columnas bajan'
                  : `${barrios ? 'Relleno: riesgo promedio del barrio · ' : ''}punto: ${fuente === 'real' ? 'manzana' : 'inmueble'} (tamaño = personas)${vista === 'riesgo' ? ' · resplandor rojo: crítico' : ` · color del punto: ${vista}`}`}
              </span>
            </div>
          </details>
          {data.length === 0 && fuente !== 'cargando' && (
            <div className="map-estado">
              <b>No hay datos para mostrar</b>
              <span>Carga un GeoJSON o CSV en «Ajustes avanzados», o ejecuta <code>npm run seed</code>.</span>
            </div>
          )}
          {zona && <ZonePanel zona={zona} inmueble={inmueble} pesos={pesos} unidad={unidad} reportes={reportesZona} onBorrarReporte={(id) => setReportes((rs) => rs.filter((x) => x.id !== id))} alerta={enAlerta.find((a) => a.barrio === zona.barrio)?.nivel} onClose={() => elegirZona(null)} />}
        </div>
      </div>

    </div>
  )
}
