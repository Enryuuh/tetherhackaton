import { useEffect, useMemo, useState } from 'react'
import { AMENAZAS, AMENAZA_LABEL, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_LABEL, type Amenaza, type Inmueble } from './data/schema'
import { cargarArchivo, cargarDatos } from './data/adapter'
import { evaluar, type ResultadoPlan } from './model/prioritize'
import { PESOS_DEFAULT } from './model/risk'
import { COSTO_UNITARIO, REDUCCION_AMENAZA_MITIGAR, REDUCCION_REUBICAR, REDUCCION_VS_COMUNICAR } from './model/measures'
import MapView from './components/Map'
import KeyAnswers from './components/KeyAnswers'
import ZonePanel from './components/ZonePanel'
import ClimaPanel, { resolverClima, type ModoClima } from './components/ClimaPanel'
import { cargarClima, climatologia, derivar, type Derivados } from './model/clima'
import { fmtCOP } from './components/format'

function exportarCSV(r: ResultadoPlan) {
  const cab = ['orden', 'barrio', 'localidad', 'medida', 'en_plan', 'amenaza', 'expuestos', 'personas_expuestas', 'criticos_antes', 'criticos_despues', 'riesgo_medio_antes', 'riesgo_medio_despues', 'costo_millones', 'reubicados', 'razon']
  const filas = r.zonas.map((z) =>
    [z.orden, z.barrio, z.localidad, z.medida, z.enPlan ? 'si' : 'no', z.amenazaDominante, z.expuestos, z.personasExpuestas, z.niveles.critico, z.nivelesDespues.critico, z.scoreMedio.toFixed(1), z.scoreMedioDespues.toFixed(1), z.costo.toFixed(0), z.reubicados, `"${z.razon.replace(/"/g, "'")}"`].join(','),
  )
  const blob = new Blob(['﻿' + [cab.join(','), ...filas].join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'plan-barranquilla-previene.csv'
  a.click()
}

export default function App() {
  const [data, setData] = useState<Inmueble[]>([])
  const [fuente, setFuente] = useState<string>('cargando…')
  const [fisica, setFisica] = useState(PESOS_DEFAULT.fisica)
  const [presupuesto, setPresupuesto] = useState(20000)
  const [amenazas, setAmenazas] = useState<Set<Amenaza>>(new Set(AMENAZAS))
  const [despues, setDespues] = useState(false)
  const [zonaSel, setZonaSel] = useState<string | null>(null)
  const [inmSel, setInmSel] = useState<string | null>(null)
  const [climaD, setClimaD] = useState<Derivados | null>(null)
  const [modoClima, setModoClima] = useState<ModoClima>({ tipo: 'base' })

  useEffect(() => {
    cargarDatos().then(({ data, fuente }) => {
      setData(data)
      setFuente(fuente === 'real' ? 'Datos abiertos reales' : 'Datos semilla (sintéticos de demostración)')
    })
    cargarClima().then((s) => s && setClimaD(derivar(s)))
  }, [])

  const pesos = useMemo(() => ({ fisica }), [fisica])
  const clim = useMemo(() => (climaD ? climatologia(climaD) : []), [climaD])
  const climaRes = useMemo(() => resolverClima(climaD, clim, modoClima), [climaD, clim, modoClima])
  const clima = climaRes.mult
  const r = useMemo(() => evaluar(data, { pesos, presupuesto, amenazas, clima }), [data, pesos, presupuesto, amenazas, clima])
  const costoTotal = useMemo(
    () => evaluar(data, { pesos, presupuesto: Infinity, amenazas, clima }).totales.costoPlan,
    [data, pesos, amenazas, clima],
  )
  const zona = r.zonas.find((z) => z.barrio === zonaSel) ?? null
  const inmueble = r.inmuebles.find((e) => e.inmueble.id === inmSel) ?? null
  const maxPres = Math.max(1000, Math.ceil(costoTotal / 1000) * 1000)

  const toggleAmenaza = (a: Amenaza) =>
    setAmenazas((s) => {
      const n = new Set(s)
      if (n.has(a)) n.delete(a)
      else n.add(a)
      return n
    })

  const subir = async (f: File | undefined) => {
    if (!f) return
    try {
      const d = await cargarArchivo(f)
      if (!d.length) throw new Error('sin filas válidas')
      setData(d)
      setFuente(`Archivo: ${f.name} (${d.length} inmuebles)`)
      setZonaSel(null)
      setInmSel(null)
    } catch (e) {
      alert(`No se pudo leer el archivo: ${(e as Error).message}`)
    }
  }

  return (
    <div className="app">
      <header className="top-bar">
        <div>
          <div className="brand">
            TETHER <span>CARIBE</span> HACK · Barranquilla Previene
          </div>
          <h1>
            Plan de prevención <span>por zona</span>
          </h1>
        </div>
        <div className="fuente">
          <span className="dot" /> {fuente} · {climaRes.titulo} · {r.totales.inmuebles.toLocaleString('es-CO')} inmuebles ·{' '}
          {r.totales.expuestos.toLocaleString('es-CO')} expuestos
        </div>
      </header>

      <KeyAnswers r={r} despues={despues} onZona={(b) => (setZonaSel(b), setInmSel(null))} />

      <div className="main">
        <aside className="side card">
          <button className={`run ${despues ? 'on' : ''}`} onClick={() => setDespues((d) => !d)}>
            {despues ? '↺ Ver situación actual' : '▶ Ejecutar plan'}
          </button>

          <label className="ctl">
            <span>
              Presupuesto <b>{fmtCOP(presupuesto)}</b> <span className="muted">de {fmtCOP(costoTotal)}</span>
            </span>
            <input type="range" min={0} max={maxPres} step={500} value={Math.min(presupuesto, maxPres)} onChange={(e) => setPresupuesto(+e.target.value)} />
          </label>

          <label className="ctl">
            <span>
              Peso vulnerabilidad física <b>{Math.round(fisica * 100)}%</b> · social <b>{Math.round((1 - fisica) * 100)}%</b>
            </span>
            <input type="range" min={0} max={1} step={0.05} value={fisica} onChange={(e) => setFisica(+e.target.value)} />
          </label>

          <div className="ctl">
            <span>Amenazas</span>
            <div className="row gap wrap">
              {AMENAZAS.map((a) => (
                <button key={a} className={`pill ${amenazas.has(a) ? 'on' : ''}`} onClick={() => toggleAmenaza(a)}>
                  {AMENAZA_LABEL[a]}
                </button>
              ))}
            </div>
          </div>

          <ClimaPanel d={climaD} clim={clim} modo={modoClima} onModo={setModoClima} resultado={climaRes} />

          <div className="eyebrow mt">Orden de intervención</div>
          <ol className="ranking">
            {r.zonas.map((z) => (
              <li
                key={z.barrio}
                className={`${z.barrio === zonaSel ? 'sel' : ''} ${z.enPlan ? '' : 'fuera'}`}
                onClick={() => (setZonaSel(z.barrio), setInmSel(null))}
              >
                <span className="orden">{z.orden}</span>
                <span className="nombre">
                  {z.barrio}
                  <small>{z.localidad}</small>
                </span>
                <span className="chip" style={{ background: MEDIDA_COLOR[z.medida] }}>
                  {MEDIDA_LABEL[z.medida]}
                </span>
                <span className="crit" title="Inmuebles críticos">
                  {z.niveles.critico || ''}
                </span>
              </li>
            ))}
          </ol>

          <div className="row gap wrap mt">
            <button className="btn" onClick={() => exportarCSV(r)}>
              ⬇ Exportar plan (CSV)
            </button>
            <label className="btn">
              ⬆ Cargar datos
              <input type="file" accept=".geojson,.json,.csv" hidden onChange={(e) => subir(e.target.files?.[0])} />
            </label>
          </div>

          <details className="supuestos">
            <summary>Supuestos del modelo</summary>
            <p>
              <b>Riesgo</b> = 100 × Amenaza × (w·Vf + (1−w)·Vs). Con escenario climático, la amenaza se multiplica por un factor de 0,6 a 1,4 según el percentil histórico de lluvia, calor y días secos (NASA POWER, 2001–2026). Niveles: bajo &lt;25, medio 25–50, alto 50–75, crítico ≥75.
            </p>
            <p>
              <b>Prioridad</b>: Σ riesgo × personas (personas-equivalentes en riesgo). Se financian zonas en ese orden estricto hasta que la siguiente no alcance (más presupuesto nunca da peor resultado).
            </p>
            <p>
              <b>Efectos</b>: mitigar baja la amenaza {Math.round(REDUCCION_AMENAZA_MITIGAR.inundacion * 100)}% (inundación),{' '}
              {Math.round(REDUCCION_AMENAZA_MITIGAR.deslizamiento * 100)}% (deslizamiento), {Math.round(REDUCCION_AMENAZA_MITIGAR.incendio * 100)}% (incendio);
              comunicar baja la vulnerabilidad social {Math.round(REDUCCION_VS_COMUNICAR * 100)}%; reubicar retira {Math.round(REDUCCION_REUBICAR * 100)}% de la exposición.
            </p>
            <p>
              <b>Costos referenciales</b> por inmueble: reubicar {fmtCOP(COSTO_UNITARIO.reubicar)}, mitigar {fmtCOP(COSTO_UNITARIO.mitigar)}, comunicar{' '}
              {fmtCOP(COSTO_UNITARIO.comunicar)}.
            </p>
          </details>
        </aside>

        <div className="map-wrap">
          <MapView
            inmuebles={r.inmuebles}
            zonas={r.zonas}
            despues={despues}
            zonaSel={zonaSel}
            inmuebleSel={inmSel}
            onSelect={(b, id) => (setZonaSel(b), setInmSel(id))}
          />
          <div className="leyenda card">
            <b>{despues ? 'Después del plan' : 'Situación actual'}</b>
            {(['critico', 'alto', 'medio', 'bajo'] as const).map((n) => (
              <span key={n} className={`lv ${n}`}>
                {NIVEL_LABEL[n]}
              </span>
            ))}
            <span className="lv sin">Sin amenaza</span>
            {despues && <span className="lv bajo-ring">Crítico que baja de nivel</span>}
          </div>
          {data.length === 0 && fuente !== 'cargando…' && (
            <div className="map-estado">
              <b>No hay datos para mostrar</b>
              <span>Carga un GeoJSON o CSV con «⬆ Cargar datos», o ejecuta <code>npm run seed</code>.</span>
            </div>
          )}
          {zona && <ZonePanel zona={zona} inmueble={inmueble} pesos={pesos} onClose={() => (setZonaSel(null), setInmSel(null))} />}
        </div>
      </div>
    </div>
  )
}
