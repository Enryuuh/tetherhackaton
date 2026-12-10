import { Fragment, Suspense, lazy, useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { FeatureCollection } from 'geojson'
import { AMENAZAS, AMENAZA_LABEL, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_LABEL, type Amenaza, type Inmueble } from './data/schema'
import { cargarDatos } from './data/adapter'
import { evaluar, posiciones, principalesFactores, soloMonitoreo, type InmuebleEvaluado, type ResultadoPlan, type Zona } from './model/prioritize'
import { aplicarVisitas, cargarReto, type DatosRetoCargados, type Fila } from './data/reto'
import { actualizarCitaSupabase, cerrarSesion, crearCitaSupabase, esFuncionario, iniciarSesion, leerCitas, leerHogares, leerVisitas, registrarEnvio, registrarVisita, sesionGuardada, supabaseConfigurado, type Cita, type Sesion, type Visita } from './data/supabase'
import Login from './components/Login'
import { costeoReto, COMUNICAR_POR_HOGAR, FRENTE_LOTE_M, leerCostos } from './model/costeoReto'
import { armarSerie, horasConAlerta, zonasEnAlerta } from './model/lluvia'
import { claveZona } from './data/schema'
import Indicadores from './components/Indicadores'
import ListaInmuebles from './components/ListaInmuebles'
import { ETIQUETA_VARIABLE } from './components/etiquetas'
import { AMENAZA_BASE, PESOS_DEFAULT, SIN_DATO, VULN_ESTADO, VULN_MATERIAL } from './model/risk'
import { COSTO_UNITARIO, REDUCCION_AMENAZA_MITIGAR, REDUCCION_REUBICAR, REDUCCION_VS_COMUNICAR } from './model/measures'
import type { ModoRetoMapa, VistaMapa } from './components/Map'
import { plural } from './components/plural'
import KeyAnswers from './components/KeyAnswers'
import ClimaPanel, { peorAguacero, resolverClima, type ModoClima } from './components/ClimaPanel'
import QuienPaga from './components/QuienPaga'

// Code-splitting por vista y paneles bajo demanda (evita cargar MapLibre/Campo/Asistente donde no se usan)
const MapView = lazy(() => import('./components/Map'))
const VistaCampo = lazy(() => import('./components/VistaCampo'))
const VistaPublica = lazy(() => import('./components/VistaPublica'))
const Asistente = lazy(() => import('./components/Asistente'))
const ZonePanel = lazy(() => import('./components/ZonePanel'))
const AlertaLluvia = lazy(() => import('./components/AlertaLluvia'))
const AlertaTemporada = lazy(() => import('./components/AlertaTemporada'))
const AlertasPanel = lazy(() => import('./components/AlertasPanel'))
import { financiar } from './model/financiamiento'
import { calcularAlertas } from './model/alertas'
import { barrioCercano, cargarReportes, guardarReportes, TIPO_REPORTE_LABEL, type Reporte, type TipoReporte } from './data/reportes'
import { cargarClima, climatologia, derivar, type Derivados } from './model/clima'
import { proyeccionDe, proyectarAño } from './model/proyeccion'
import { fmtCOP } from './components/format'
import { GLIFO_REPORTE, Icono } from './components/iconos'

type FiltroAmenaza = 'todas' | Exclude<Amenaza, 'ninguna'>
type VistaPrincipal = 'planeacion' | 'campo'

/** La consulta ciudadana vive en su propio link (/consulta), separada de la herramienta de la Alcaldía */
/** Acceso de prueba (sin cuenta): dura mientras la pestaña esté abierta */
const CLAVE_PRUEBA = 'pq-funcionario-prueba'
let seqCitaLocal = 0

const SOLO_CONSULTA = /\/consulta\/?$/.test(window.location.pathname) || new URLSearchParams(window.location.search).get('vista') === 'publica'
type PestanaPlaneacion = 'zonas' | 'inmuebles'

const CORTO: Record<Exclude<Amenaza, 'ninguna'>, string> = { inundacion: 'Inundación', deslizamiento: 'Deslizamiento', incendio: 'Incendio' }

const celda = (v: unknown) => `"${String(v).replace(/"/g, "'")}"`
function descargar(nombre: string, cab: string[], filas: unknown[][]) {
  const blob = new Blob(['\uFEFF' + [cab.join(','), ...filas.map((f) => f.map(celda).join(','))].join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nombre
  a.click()
}

/** Plan de prevención por zona (entregable 3). */
function exportarCSV(r: ResultadoPlan) {
  descargar(
    'plan_prevencion_por_zona.csv',
    ['orden', 'zona', 'localidad', 'medida', 'en_plan', 'amenaza', 'inmuebles', 'personas', 'criticos_antes', 'criticos_despues', 'menores5_criticos', 'adultos_mayores_criticos', 'discapacidad_criticos', 'reubicar', 'mitigar', 'comunicar', 'vigilar', 'construcciones_2026', 'riesgo_medio_antes', 'riesgo_medio_despues', 'costo_millones', 'razon'],
    r.zonas.map((z) => [z.orden, z.barrio, z.localidad, z.medida, z.enPlan ? 'si' : 'no', z.amenazaDominante, z.n, z.personas, z.niveles.critico, z.nivelesDespues.critico, z.vulnerablesCriticos.menores_5, z.vulnerablesCriticos.adultos_mayores, z.vulnerablesCriticos.discapacidad, z.grupos.reubicar, z.grupos.mitigar, z.grupos.comunicar, z.grupos.vigilar, z.nuevas, z.scoreMedio.toFixed(1), z.scoreMedioDespues.toFixed(1), z.costo.toFixed(0), z.razon]),
  )
}

/** Resultados por inmueble (entregable 2): id, puntaje, nivel y posición en la priorización. */
function exportarResultados(r: ResultadoPlan, pos: Map<string, number>, pesoFisica: number) {
  const orden = [...r.inmuebles].sort((a, b) => (pos.get(a.inmueble.id) ?? 0) - (pos.get(b.inmueble.id) ?? 0))
  descargar(
    'resultados_riesgo_inmuebles.csv',
    ['id_inmueble', 'puntaje', 'nivel', 'posicion', 'zona', 'barrio', 'localidad', 'tipo_amenaza', 'amenaza', 'vuln_fisica', 'vuln_social', 'factores_principales', 'medida', 'puntaje_si_se_ejecuta', 'nivel_si_se_ejecuta'],
    orden.map((e: InmuebleEvaluado) => [e.inmueble.id, e.riesgo.score.toFixed(1), e.riesgo.nivel, pos.get(e.inmueble.id), claveZona(e.inmueble), e.inmueble.barrio, e.inmueble.localidad, e.inmueble.amenaza_tipo, e.riesgo.A.toFixed(3), e.riesgo.Vf.toFixed(3), e.riesgo.Vs.toFixed(3), principalesFactores(e, pesoFisica).map((k) => ETIQUETA_VARIABLE[k] ?? k).join('; '), e.medida, e.scoreDespues.toFixed(1), e.nivelDespues]),
  )
}

const cuesta = (z: Zona) => !soloMonitoreo(z)

export default function App() {
  const [data, setData] = useState<Inmueble[]>([])
  const [fuente, setFuente] = useState<'cargando' | 'real' | 'semilla' | 'archivo' | 'reto'>('cargando')
  const [dataset, setDataset] = useState<'reto' | 'ciudad'>('reto')
  // La herramienta interna es solo para funcionarios: sin sesión (real o de prueba) se muestra la pantalla de acceso
  const [rol, setRol] = useState<'funcionario' | 'publico'>(() => (sessionStorage.getItem(CLAVE_PRUEBA) || !supabaseConfigurado || sesionGuardada() ? 'funcionario' : 'publico'))
  const [vistaPrincipal, setVistaPrincipal] = useState<VistaPrincipal>(() =>
    (() => {
      const v = new URLSearchParams(window.location.search).get('vista')
      return v === 'campo' ? v : 'planeacion'
    })(),
  )
  const [pestana, setPestana] = useState<PestanaPlaneacion>('zonas')
  useEffect(() => {
    if (SOLO_CONSULTA) return
    const url = new URL(window.location.href)
    if (vistaPrincipal !== 'planeacion') url.searchParams.set('vista', vistaPrincipal)
    else url.searchParams.delete('vista')
    window.history.replaceState({}, '', url.toString())
  }, [vistaPrincipal])
  const [tema, setTema] = useState<'claro' | 'oscuro'>(() => {
    try {
      return localStorage.getItem('bp-tema') === 'oscuro' ? 'oscuro' : 'claro'
    } catch {
      return 'claro'
    }
  })
  useEffect(() => {
    document.documentElement.dataset.theme = tema === 'claro' ? 'light' : 'dark'
    try {
      localStorage.setItem('bp-tema', tema)
    } catch {
      // ignorar
    }
  }, [tema])
  const [reto, setReto] = useState<DatosRetoCargados | null>(null)
  const [horaLluvia, setHoraLluvia] = useState(0)

  // Sesión de funcionario (Supabase)
  const [sesion, setSesion] = useState<Sesion | null>(() => (supabaseConfigurado ? sesionGuardada() : null))
  const [hogaresFilas, setHogaresFilas] = useState<Fila[]>([])
  const [visitas, setVisitas] = useState<Visita[]>([])
  const [citas, setCitas] = useState<Cita[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('bp-citas-demo') ?? '[]') as Cita[]
    } catch {
      return []
    }
  })
  const [verLogin, setVerLogin] = useState(false)
  const [errorSb, setErrorSb] = useState('')

  const cargarProtegidos = (s: Sesion) =>
    Promise.all([leerHogares(s), leerVisitas(s), leerCitas(s)])
      .then(([h, v, c]) => (setHogaresFilas(h), setVisitas(v), c.length && setCitas(c), setErrorSb('')))
      .catch((e) => setErrorSb((e as Error).message))

  useEffect(() => {
    if (sesion) cargarProtegidos(sesion)
    else (setHogaresFilas([]), setVisitas([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesion])

  useEffect(() => {
    try {
      localStorage.setItem('bp-citas-demo', JSON.stringify(citas))
    } catch {
      // ignorar si localStorage no está disponible
    }
  }, [citas])


  // Reto: dos roles con accesos distintos. Sin sesión se entra como consulta pública (solo agregados)
  useEffect(() => {
    if (supabaseConfigurado && !sesion && !sessionStorage.getItem(CLAVE_PRUEBA)) setRol('publico')
  }, [sesion])

  const agendarCita = async (c: Omit<Cita, 'id' | 'estado'>): Promise<Cita> => {
    if (sesion) {
      try {
        const creada = await crearCitaSupabase(sesion, c)
        setCitas((cs) => [creada, ...cs])
        return creada
      } catch {
        // respaldo local si falla red o permisos
      }
    }
    const local: Cita = { id: Date.now() * 1000 + (++seqCitaLocal % 1000), ...c, estado: 'agendada' }
    setCitas((cs) => [local, ...cs])
    return local
  }

  const actualizarCita = async (id: number, cambios: Partial<Pick<Cita, 'estado' | 'fecha' | 'franja' | 'canal' | 'notas'>>) => {
    if (sesion) {
      try {
        const act = await actualizarCitaSupabase(sesion, id, cambios)
        setCitas((cs) => cs.map((c) => (c.id === id ? act : c)))
        return
      } catch {
        // respaldo local
      }
    }
    setCitas((cs) => cs.map((c) => (c.id === id ? { ...c, ...cambios } : c)))
  }

  const entrar = async (email: string, password: string) => {
    const s = await iniciarSesion(email, password)
    if (!(await esFuncionario(s))) {
      cerrarSesion()
      throw new Error('La cuenta existe pero no está registrada como funcionario.')
    }
    setSesion(s)
    setRol('funcionario')
    setVerLogin(false)
  }

  const entrarPrueba = () => (sessionStorage.setItem(CLAVE_PRUEBA, '1'), setRol('funcionario'), setVerLogin(false))
  const salir = () => (sessionStorage.removeItem(CLAVE_PRUEBA), cerrarSesion(), setSesion(null), setRol('publico'), setVistaPrincipal('planeacion'), setInmSel(null), setPestana('zonas'))

  const guardarVisita = async (v: Visita) => {
    if (!sesion) throw new Error('Inicia sesión como funcionario')
    const nueva = await registrarVisita(sesion, v)
    setVisitas((vs) => [...vs, { ...v, id: nueva?.id }])
  }

  const [archivo, setArchivo] = useState('')
  const [barrios, setBarrios] = useState<FeatureCollection | null>(null)
  const [fisica, setFisica] = useState(PESOS_DEFAULT.fisica)
  const [pct, setPct] = useState(25)
  const [montoManual, setMontoManual] = useState<number | null>(null)
  const [filtro, setFiltro] = useState<FiltroAmenaza>('todas')
  const [despues, setDespues] = useState(false)
  const [ladoPlegado, setLadoPlegado] = useState(false)
  const [modoAlerta, setModoAlerta] = useState<'temporada' | 'lluvia'>('temporada')
  const [verResultado, setVerResultado] = useState(false)
  const [zonaSel, setZonaSel] = useState<string | null>(null)
  const [inmSel, setInmSel] = useState<string | null>(null)
  const [climaD, setClimaD] = useState<Derivados | null>(null)
  const [modoClima, setModoClima] = useState<ModoClima>({ tipo: 'base' })
  const [buscar, setBuscar] = useState('')
  const [localidad, setLocalidad] = useState('')
  const [listaAbierta, setListaAbierta] = useState(false)
  const [verAlertas, setVerAlertas] = useState(false)
  const [centrarTick, setCentrarTick] = useState(0)
  const [modoReto, setModoReto] = useState<ModoRetoMapa>('hex')
  const [vista, setVista] = useState<VistaMapa>('riesgo')
  const [tresD, setTresD] = useState(false)
  const [modoReporte, setModoReporte] = useState(false)
  const [pendiente, setPendiente] = useState<{ lon: number; lat: number; barrio: string } | null>(null)
  const [tipoRep, setTipoRep] = useState<TipoReporte>('arroyo')
  const [textoRep, setTextoRep] = useState('')
  const [reportes, setReportes] = useState<Reporte[]>(() => cargarReportes())
  useEffect(() => guardarReportes(reportes), [reportes])

  useEffect(() => {
    setFuente('cargando')
    setZonaSel(null)
    setInmSel(null)
    setDespues(false)
    setBarrios(null)
    if (dataset === 'reto') {
      cargarReto()
        .then((d) => {
          setReto(d)
          setData(d.data)
          setBarrios(d.areas)
          setFuente('reto')
          const s = armarSerie(d.lluvia, d.estaciones)
          setHoraLluvia(horasConAlerta(s, d.zonas)[0] ?? 0)
        })
        .catch(() => (setData([]), setFuente('reto')))
      return
    }
    cargarDatos().then(({ data, fuente }) => {
      setData(data)
      setFuente(fuente)
      if (fuente === 'real')
        fetch('/data/real/barrios.geojson')
          .then((r) => (r.ok ? r.json() : null))
          .then((g) => g?.features && setBarrios(g))
          .catch(() => undefined)
    })
  }, [dataset])

  useEffect(() => {
    if (SOLO_CONSULTA) return
    cargarClima().then((s) => s && setClimaD(derivar(s)))
  }, [])

  const esReto = fuente === 'reto' && !!reto
  const funcionario = rol === 'funcionario'
  const costeo = useMemo(
    () => (reto ? costeoReto(leerCostos(reto.costos), reto.geometria, (clave) => clave.split(' ')[0]) : undefined),
    [reto],
  )
  const serie = useMemo(() => (reto ? armarSerie(reto.lluvia, reto.estaciones) : null), [reto])

  const pesos = useMemo(() => ({ fisica }), [fisica])
  const datos = useMemo(() => aplicarVisitas(data, visitas), [data, visitas])
  const amenazas = useMemo(() => new Set<Amenaza>(filtro === 'todas' ? AMENAZAS : [filtro]), [filtro])
  const clim = useMemo(() => (climaD ? climatologia(climaD) : []), [climaD])
  const climaRes = useMemo(() => resolverClima(climaD, clim, modoClima), [climaD, clim, modoClima])
  // El calendario climático (NASA POWER) ajusta el riesgo en ambos datasets según lluvia, sequía o fecha elegida
  const clima = climaRes.mult
  const base = { pesos, amenazas, clima, vulnerabilidad: 'relativa' as const, costeo: esReto ? costeo : undefined }

  const costoTotal = useMemo(
    () => evaluar(datos, { ...base, presupuesto: Infinity }).totales.costoPlan,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datos, pesos, amenazas, clima, costeo, esReto],
  )
  const primeraZona = useMemo(() => {
    const zs = evaluar(datos, { ...base, presupuesto: Infinity }).zonas
    return zs.length ? Math.min(...zs.filter((z) => z.orden === 1).map((z) => z.costo)) : 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  useEffect(() => {
    if (!costoTotal || !primeraZona) return
    setMontoManual(null)
    setPct((p) => (p === 25 && (costoTotal * 25) / 100 < primeraZona ? ([50, 100].find((x) => (costoTotal * x) / 100 >= primeraZona) ?? 100) : p))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const presupuesto = montoManual != null ? Math.max(0, montoManual) : (costoTotal * pct) / 100
  const pctEfectivo = costoTotal > 0 ? Math.min(100, Math.round((presupuesto / costoTotal) * 100)) : 0
  const fijarPct = (p: number) => (setMontoManual(null), setPct(p))
  const fijarMonto = (valor: string) => {
    const limpio = valor.replace(/[^\d.]/g, '')
    if (!limpio) return setMontoManual(0)
    const num = Number(limpio)
    if (Number.isFinite(num)) {
      setMontoManual(num)
      if (costoTotal > 0) setPct(Math.min(100, Math.round((num / costoTotal) * 100)))
    }
  }
  const r = useMemo(
    () => evaluar(datos, { ...base, presupuesto }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datos, pesos, presupuesto, amenazas, clima, costeo, esReto],
  )
  const pos = useMemo(() => posiciones(r.inmuebles), [r.inmuebles])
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

  const elegirZona = (b: string | null, id: string | null = null) => (setZonaSel(b), setInmSel(id))

  const fin = useMemo(() => financiar(r), [r])
  const alertas = useMemo(() => (esReto ? [] : calcularAlertas(r, clima, modoClima.tipo === 'base' ? '' : climaRes.titulo)), [r, clima, modoClima.tipo, climaRes.titulo, esReto])
  const alertasLluvia = useMemo(() => (reto && serie ? zonasEnAlerta(serie, horaLluvia, reto.zonas, reto.data) : []), [reto, serie, horaLluvia])
  const enAlerta = useMemo(() => {
    if (esReto) return verAlertas ? alertasLluvia.map((a) => ({ barrio: a.zona.clave, nivel: 'roja' as const })) : []
    const m = new Map<string, 'naranja' | 'roja'>()
    for (const a of alertas) for (const b of a.barrios) if (m.get(b.barrio) !== 'roja') m.set(b.barrio, a.nivel)
    return [...m].map(([barrio, nivel]) => ({ barrio, nivel }))
  }, [alertas, alertasLluvia, esReto, verAlertas])
  const personasAlerta = esReto ? alertasLluvia.reduce((a, x) => a + x.personas, 0) : alertas.reduce((a, x) => a + x.personas, 0)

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

  const soloMapa = new URLSearchParams(window.location.search).get('solo') === 'mapa'

  if (SOLO_CONSULTA)
    return (
      <div className="app consulta-app">
        <header className="consulta-cab">
          <div className="consulta-cab-izq">
            <img className="marca-img" src={tema === 'claro' ? '/marca/previene-quilla.svg' : '/marca/previene-quilla-dark.svg'} alt="Previene Quilla" width="290" height="92" />
            <span>Consulta ciudadana · Barranquilla</span>
          </div>
          <button
            className="btn-tema icono"
            onClick={() => setTema((t) => (t === 'claro' ? 'oscuro' : 'claro'))}
            title={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
            aria-label={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
          >
            <Icono n={tema === 'claro' ? 'luna' : 'sol'} size={18} grosor={1.8} />
          </button>
        </header>
        <Suspense fallback={<div className="vista-cargando"><div className="spinner" /><span>Cargando consulta ciudadana…</span></div>}>
          <VistaPublica
            inmuebles={r.inmuebles}
            zonas={r.zonas}
            zonasReto={esReto ? reto?.zonas : undefined}
            barriosGeo={barrios}
            amenazaGeo={esReto ? reto?.geo : null}
            tema={tema}
            datasetId={`${fuente}-${archivo}`}
          />
        </Suspense>
      </div>
    )

  if (!funcionario)
    return (
      <div className="app acceso-app">
        <Login pantalla onEntrar={entrar} onDemo={entrarPrueba} conCuenta={supabaseConfigurado} />
      </div>
    )

  return (
    <div className={soloMapa ? 'app solo-mapa' : 'app'}>
      <header className="top-bar limpia">
        <div className="marca">
          <img className="marca-img" src={tema === 'claro' ? '/marca/previene-quilla.svg' : '/marca/previene-quilla-dark.svg'} alt="Previene Quilla" width="290" height="92" />
          <div>
            <h1 className="sr-only">Previene Quilla</h1>
            <div className="brand">
              {esReto
                ? `Sample oficial del reto · ${data.length} inmuebles · ${r.zonas.length} zonas`
                : `Datos abiertos reales · ${data.length.toLocaleString('es-CO')} ${unidad} · DANE, POT .gov.co y NASA`}
            </div>
          </div>
        </div>

        {/* Selector claro de las 2 vistas principales */}
        <nav className="vistas-nav" aria-label="Vistas principales">
          <button
            className={vistaPrincipal === 'planeacion' ? 'on' : ''}
            onClick={() => setVistaPrincipal('planeacion')}
          >
            Planeación del riesgo
          </button>
          <button
            className={vistaPrincipal === 'campo' ? 'on' : ''}
            onClick={() => (setVistaPrincipal('campo'), !funcionario && setVerLogin(true))}
          >
            Funcionario de campo {citas.length > 0 && <span className="badge-n">{citas.length}</span>}
          </button>
          <a className="nav-externo" href="/consulta" target="_blank" rel="noopener" title="Abre la página pública en otra pestaña">
            Consulta ciudadana ↗
          </a>
        </nav>

        <div className="controles-top">
          <button
            className="btn-tema icono"
            onClick={() => setTema((t) => (t === 'claro' ? 'oscuro' : 'claro'))}
            title={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
            aria-label={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
          >
            <Icono n={tema === 'claro' ? 'luna' : 'sol'} size={18} grosor={1.8} />
          </button>
          <div className="seg-mapa" role="group" aria-label="Dataset">
            <button
              className={dataset === 'reto' ? 'on' : ''}
              onClick={() => setDataset('reto')}
              title="Sample oficial del reto (910 inmuebles sintéticos, sin mezclar)"
            >
              Sample
            </button>
            <button
              className={dataset === 'ciudad' ? 'on' : ''}
              onClick={() => setDataset('ciudad')}
              title="Ejemplo real de Barranquilla con datos abiertos: DANE, POT barranquilla.gov.co, NASA POWER y NASA FIRMS"
            >
              Barranquilla
            </button>
          </div>
          {funcionario ? (
            <div className="seg-mapa" role="group" aria-label="Sesión">
              <span className="sesion-email small" title="Rol funcionario: ve inmuebles; los hogares solo con sesión de Supabase">
                {sesion ? sesion.email : 'Funcionario de prueba'}
              </span>
              <button onClick={salir} title="Cerrar la sesión de funcionario">
                Salir
              </button>
            </div>
          ) : (
            <button className="btn-tema" onClick={() => setVerLogin(true)} title="Entrar como funcionario (detalle por inmueble y agenda de campo)">
              Entrar como funcionario
            </button>
          )}
          {errorSb && <span className="small aviso-dato">{errorSb}</span>}
        </div>
      </header>

      {vistaPrincipal === 'campo' && !funcionario ? (
        // Ley 1581: la agenda de campo muestra inmuebles y datos derivados de hogares; la consulta pública no la ve
        <div className="main campo-cerrado">
          <div className="card">
            <h2>Agenda de campo · solo funcionarios</h2>
            <p className="small muted">Entra como funcionario para ver los inmuebles de cada zona y agendar visitas. La consulta pública está en su propio link.</p>
            <div className="row gap">
              <button className="run" onClick={() => setVerLogin(true)}>
                Entrar como funcionario
              </button>
              <button className="btn" onClick={() => setVistaPrincipal('planeacion')}>
                Volver a Planeación
              </button>
            </div>
          </div>
        </div>
      ) : vistaPrincipal === 'campo' ? (
        <Suspense fallback={<div className="vista-cargando"><div className="spinner" /><span>Cargando agenda de campo…</span></div>}>
          <VistaCampo
            inmuebles={r.inmuebles}
            hogares={hogaresFilas}
            citas={citas}
            sesionEmail={sesion?.email ?? null}
            onVerEnMapa={(z, id) => {
              setRol('funcionario')
              setVistaPrincipal('planeacion')
              elegirZona(z, id)
            }}
            onAgendar={agendarCita}
            onActualizarCita={actualizarCita}
          />
        </Suspense>
      ) : (
      <div className={`main${ladoPlegado ? ' lado-plegado' : ''}`}>
        <div className="left-col" hidden={ladoPlegado}>
              {!esReto && fuente === 'real' && (
                <details className="fuentes-real card">
                  <summary>
                    <span className="dot" aria-hidden="true" />
                    <b>Ejemplo real · Datos abiertos oficiales</b>
                    <span className="small muted">DANE · POT .gov.co · NASA</span>
                  </summary>
                  <p className="small muted">
                    Esta vista aplica el mismo modelo sobre las <b>7.812 manzanas reales de Barranquilla</b> usando solo datos abiertos publicados (sin datos personales):
                  </p>
                  <ul className="fuentes-lista small">
                    <li><b>Alcaldía / POT (barranquilla.gov.co):</b> amenazas U-10 y U-11, arroyos, áreas en riesgo y 179 barrios U-17.</li>
                    <li><b>DANE (dane.gov.co):</b> censo CNPV/MGN 2018 e IPM por manzana censal.</li>
                    <li><b>NASA (POWER y FIRMS):</b> clima diario 2001–2026, proyecciones 2030–2050 y focos de calor VIIRS/MODIS.</li>
                    <li><b>Copernicus, ESA WorldCover y OSM:</b> relieve DEM 30 m, cobertura vegetal y huellas de edificios.</li>
                  </ul>
                  <a className="small fuentes-link" href="/data/real/FUENTES.md" target="_blank" rel="noopener">
                    Ver trazabilidad y URLs completas (FUENTES.md) ↗
                  </a>
                </details>
              )}
              <KeyAnswers r={r} despues={despues} unidad={unidad} onZona={(b) => elegirZona(b)} />

              <aside className="side card">
                {/* Menú en 4 secciones numeradas que se despliegan por partes */}
                {/* 1 · Presupuesto: la palanca principal (Pregunta 2), abierta por defecto */}
                <details className="paso seccion" open>
                  <summary>
                    <span className="sec-n">1</span>
                    <span className="sec-t">Presupuesto</span>
                    <span className="sec-v">
                      {pctEfectivo}% · {fmtCOP(presupuesto)}
                    </span>
                  </summary>
                  <div className="row between gap">
                    <span className="small muted">Monto a invertir</span>
                    <div className="pres-input-wrap" title="Escribe el monto en millones de pesos (COP)">
                      <span className="small muted">$</span>
                      <input
                        className="pres-input"
                        type="number"
                        min={0}
                        max={Math.ceil(costoTotal * 1.2) || 500000}
                        step={1000}
                        value={Math.round(presupuesto)}
                        onChange={(e) => fijarMonto(e.target.value)}
                        aria-label="Monto del presupuesto en millones de pesos"
                      />
                      <span className="small muted">M</span>
                    </div>
                  </div>
                  <input type="range" min={0} max={100} step={1} value={pctEfectivo} onChange={(e) => fijarPct(+e.target.value)} aria-label="Presupuesto" />
                  <div className="pills-pres">
                    {[10, 25, 50, 100].map((p) => (
                      <button key={p} className={`pill ${montoManual == null && pct === p ? 'on' : ''}`} onClick={() => fijarPct(p)}>
                        {p}%
                      </button>
                    ))}
                  </div>
                </details>
                {/* 2 · Amenaza y clima: plegados en una línea que dice qué está activo */}
                <details className="paso escenario">
                  <summary>
                    <span className="sec-n">2</span>
                    <span className="sec-t">Escenario</span>
                    <span className={`tag ${filtro !== 'todas' ? 'ok' : ''}`} title="Amenazas incluidas">{filtro === 'todas' ? 'Todas' : CORTO[filtro]}</span>
                    <span className={`tag ${modoClima.tipo !== 'base' ? 'ok' : ''}`} title={modoClima.tipo === 'base' ? 'Año normal' : climaRes.titulo}>{modoClima.tipo === 'base' ? 'Año normal' : climaRes.titulo}</span>
                  </summary>
                  <div className="seg cuatro" role="group" aria-label="Amenaza">
                    {(['todas', ...AMENAZAS] as FiltroAmenaza[]).map((a) => (
                      <button key={a} className={filtro === a ? 'on' : ''} onClick={() => setFiltro(a)}>
                        {a === 'todas' ? 'Todas' : CORTO[a]}
                        <small>{(conteoAmenaza[a] ?? 0).toLocaleString('es-CO')}</small>
                      </button>
                    ))}
                  </div>
                  <span className="small muted">Clima (reordena prioridades)</span>
                  <ClimaPanel d={climaD} clim={clim} modo={modoClima} onModo={setModoClima} resultado={climaRes} />
                    <label className="ctl">
                      <span>Peso de vulnerabilidad física vs. social</span>
                      <input type="range" min={0} max={1} step={0.05} value={fisica} onChange={(e) => setFisica(+e.target.value)} />
                      <span className="row between small">
                        <span>Vivienda (Vf) {Math.round(fisica * 100)}%</span>
                        <span>Hogar (Vs) {Math.round((1 - fisica) * 100)}%</span>
                      </span>
                    </label>
                    <details className="supuestos">
                      <summary>Fórmula y supuestos del modelo</summary>
                      <p>
                        <b>Riesgo</b> = 100 × A × (w·Vf + (1−w)·Vs). Niveles: bajo &lt;25, medio 25–50, alto 50–75, crítico ≥75.
                      </p>
                      {esReto ? (
                        <p>
                          Amenaza base (alta {AMENAZA_BASE.alta}, media {AMENAZA_BASE.media}, baja {AMENAZA_BASE.baja}) ± 0,10 por sitio + historial. Material/estado sin dato = {SIN_DATO} (concreto {VULN_MATERIAL['Bloque/concreto']}, madera {VULN_MATERIAL.Madera}, bueno {VULN_ESTADO.Bueno}). Costos con referencia oficial ({FRENTE_LOTE_M} m muro, ${Math.round(COMUNICAR_POR_HOGAR * 1e6).toLocaleString('es-CO')}/hogar comunicar).
                        </p>
                      ) : (
                        <p>
                          Efectos: mitigar −{Math.round(REDUCCION_AMENAZA_MITIGAR.inundacion * 100)}% inundación / −{Math.round(REDUCCION_AMENAZA_MITIGAR.deslizamiento * 100)}% deslizamiento / −{Math.round(REDUCCION_AMENAZA_MITIGAR.incendio * 100)}% incendio; comunicar −{Math.round(REDUCCION_VS_COMUNICAR * 100)}% Vs; reubicar −{Math.round(REDUCCION_REUBICAR * 100)}% exposición. Costos referenciales: {fmtCOP(COSTO_UNITARIO.reubicar)} reubicar.
                        </p>
                      )}
                    </details>
                </details>

                {/* 3 · Metas: desplegable que se abre encima, para no ocupar espacio */}
                <details className="paso metas-pop">
                  <summary>
                    <span className="sec-n">3</span>
                    <span className="sec-t">Metas</span>
                    <span className="tag ok">{despues ? `${r.totales.criticosDespues} tras el plan` : `${r.totales.criticosQueBajan} bajan con el plan`}</span>
                  </summary>
                  <div className="metas-cuerpo card">
                    <Indicadores r={r} despues={despues} conHogares={esReto} />
                    {!esReto && <QuienPaga f={fin} />}
                  </div>
                </details>

                {/* 4 · Orden de atención: el ranking, siempre a la vista */}
                <div className="sec-cab">
                  <span className="sec-n">4</span>
                  <span className="sec-t">Orden de atención</span>
                  <span className="sec-v">{despues ? 'plan ejecutado' : 'por prioridad'}</span>
                </div>
                {funcionario && (
                  <div className="seg pestanas dos" role="tablist">
                    <button role="tab" aria-selected={pestana === 'zonas'} className={pestana === 'zonas' ? 'on' : ''} onClick={() => setPestana('zonas')}>
                      Zonas<small>{r.zonas.length}</small>
                    </button>
                    <button role="tab" aria-selected={pestana === 'inmuebles'} className={pestana === 'inmuebles' ? 'on' : ''} onClick={() => setPestana('inmuebles')}>
                      {fem ? 'Manzanas' : 'Inmuebles'}
                      <small>{r.inmuebles.length.toLocaleString('es-CO')}</small>
                    </button>
                  </div>
                )}

                {(pestana === 'zonas' || !funcionario) && (
                  <section className="paso grow">
                    <div className="row gap">
                      <input className="buscar" type="search" aria-label={esReto ? 'Buscar zona' : 'Buscar barrio'} placeholder={esReto ? 'Buscar zona…' : 'Buscar barrio…'} value={buscar} onChange={(e) => setBuscar(e.target.value)} />
                      {localidades.length > 1 && (
                        <select className="buscar" value={localidad} onChange={(e) => setLocalidad(e.target.value)} aria-label="Localidad">
                          <option value="">Todas</option>
                          {localidades.map((l) => (
                            <option key={l}>{l}</option>
                          ))}
                        </select>
                      )}
                      <button className="btn btn-ghost" onClick={() => exportarCSV(r)} title="Descargar plan por zona (CSV)" aria-label="Descargar plan por zona (CSV)">
                        ⬇
                      </button>
                    </div>
                    <ol className="ranking">
                      {visibles.map((z, k) => (
                        <Fragment key={z.barrio}>
                          {z.orden >= corte && (k === 0 ? true : visibles[k - 1].orden < corte) && (
                            <li className="corte" aria-hidden>
                              Límite del presupuesto
                            </li>
                          )}
                          <li
                            className={`${z.barrio === zonaSel ? 'sel' : ''} ${z.enPlan || !cuesta(z) ? '' : 'fuera'}`}
                            onClick={() => elegirZona(z.barrio)}
                            tabIndex={0}
                            onKeyDown={(e) => e.key === 'Enter' && elegirZona(z.barrio)}
                          >
                            <span className="orden">{z.orden}</span>
                            <span className="nombre" title={z.localidad}>
                              {z.barrio}
                            </span>
                            <span className="chip-medida" style={{ '--mc': MEDIDA_COLOR[z.medida] } as CSSProperties}>
                              {MEDIDA_LABEL[z.medida]}
                            </span>
                            <span className="crit" title="Críticos">
                              {z.niveles.critico || ''}
                            </span>
                          </li>
                        </Fragment>
                      ))}
                      {!visibles.length && <li className="muted small">Ninguna zona coincide.</li>}
                    </ol>
                  </section>
                )}

                {pestana === 'inmuebles' && funcionario && (
                  <section className="paso grow">
                    <div className="row between">
                      <span className="small muted">Priorizados por puntaje</span>
                      <button className="btn" onClick={() => exportarResultados(r, pos, fisica)}>
                        ⬇ Resultados CSV
                      </button>
                    </div>
                    <ListaInmuebles inmuebles={r.inmuebles} posicion={pos} pesoFisica={fisica} despues={despues} seleccionado={inmSel} onSelect={(z, id) => elegirZona(z, id)} />
                  </section>
                )}

              </aside>
        </div>

        <div className="map-wrap">
          <button className="plegar-lado" onClick={() => setLadoPlegado((v) => !v)} aria-expanded={!ladoPlegado} title={ladoPlegado ? 'Mostrar panel' : 'Ocultar panel'}>
            {ladoPlegado ? '›' : '‹'}
          </button>
          <Suspense fallback={<div className="map-estado"><div className="spinner" /><span>Cargando mapa…</span></div>}>
            <MapView
              key={tema}
              tema={tema}
              centrarTick={centrarTick}
              modoReto={modoReto}
              inmuebles={r.inmuebles}
              zonas={r.zonas}
              barrios={barrios}
              despues={despues}
              zonaSel={zonaSel}
              inmuebleSel={inmSel}
              onSelect={(b, id) => elegirZona(b, id)}
              alerta={enAlerta}
              reportes={esReto ? [] : reportes}
              modoReporte={!esReto && modoReporte}
              onReportar={marcarReporte}
              vista={esReto ? 'riesgo' : vista}
              tresD={!esReto && tresD}
              capasCiudad={!esReto}
              amenaza={esReto ? reto!.geo : null}
              publico={!funcionario}
              datasetId={`${fuente}-${archivo}`}
            />
          </Suspense>
          {soloMapa && (
            <a className="salir-solo" href={window.location.pathname}>
              ← Volver a la app completa
            </a>
          )}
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
          {despues && verResultado && !verAlertas && (
            <div className="resultado-plan card" role="status">
              <button className="close" onClick={() => setVerResultado(false)} aria-label="Cerrar resultado">
                ×
              </button>
              <div className="eyebrow">Resultado del plan</div>
              <b className="rp-tit">
                {plural(r.totales.zonasEnPlan, 'zona atendida', 'zonas atendidas')} · {fmtCOP(r.totales.costoPlan)}
              </b>
              <div className="rp-cifras">
                <span>
                  Críticos <b>{r.totales.criticosAntes} → {r.totales.criticosDespues}</b>
                </span>
                <span>
                  Salen de crítico <b>{r.totales.personasQueBajan.toLocaleString('es-CO')} personas</b>
                </span>
              </div>
              <details className="rp-detalle">
                <summary>Ver detalle de lo que se hizo</summary>
                <ol>
                  {r.zonas
                    .filter((z) => z.enPlan && z.orden > 0)
                    .sort((a, b) => a.orden - b.orden)
                    .map((z) => (
                      <li key={z.barrio} onClick={() => elegirZona(z.barrio)}>
                        <span className="chip" style={{ background: MEDIDA_COLOR[z.medida] }}>
                          {MEDIDA_LABEL[z.medida]}
                        </span>
                        <span className="nombre">{z.barrio}</span>
                        <span className="small muted">
                          crít. {z.niveles.critico}→{z.nivelesDespues.critico}
                        </span>
                      </li>
                    ))}
                </ol>
              </details>
            </div>
          )}
          <div className="acciones-mapa">
            <button className={`run ${despues ? 'on' : ''}`} onClick={() => (setVerResultado(!despues), setDespues(!despues))}>
              {despues ? '↺ Ver situación actual' : '▶ Ejecutar plan'}
            </button>
            <button className={`btn-mapa ${verAlertas ? 'activo' : ''}`} onClick={() => setVerAlertas((v) => !v)}>
              <Icono n="campana" size={14} /> Alertas{personasAlerta > 0 && verAlertas ? ` · ${personasAlerta.toLocaleString('es-CO')}` : ''}
            </button>
            <button className="btn-mapa" onClick={() => (elegirZona(null), setCentrarTick((n) => n + 1))} title="Volver a centrar en Barranquilla">
              ⌖ Centrar
            </button>
            {esReto && (
              <div className="seg-mapa" role="group" aria-label="Estilo de zonas en el mapa">
                {(
                  [
                    ['hex', 'Hexágonos'],
                    ['puntos', 'Puntos'],
                    ['zonas', 'Calor y cauces'],
                  ] as const
                ).map(([m, label]) => (
                  <button key={m} className={modoReto === m ? 'on' : ''} onClick={() => setModoReto(m)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {!esReto && (
              <button className={`btn-mapa ${modoReporte ? 'activo' : ''}`} onClick={() => (setModoReporte((m) => !m), setPendiente(null))}>
                <Icono n="pin" size={14} /> {modoReporte ? 'Toca el mapa…' : 'Reportar'}
              </button>
            )}
          </div>

          {!esReto && !verAlertas && (
            <div className="vista-mapa" role="group" aria-label="Cómo ver el mapa">
              <div className="seg-mapa">
                {(['riesgo', 'amenaza', 'medida'] as const).map((v) => (
                  <button key={v} className={vista === v ? 'on' : ''} onClick={() => setVista(v)} disabled={tresD}>
                    {v === 'riesgo' ? 'Riesgo' : v === 'amenaza' ? 'Amenaza' : 'Medida'}
                  </button>
                ))}
              </div>
              <button className={`btn-mapa btn-3d ${tresD ? 'activo' : ''}`} onClick={() => setTresD((t) => !t)}>
                {tresD ? '2D' : '3D'}
              </button>
            </div>
          )}

          <Suspense fallback={null}>
            {verAlertas && esReto && modoAlerta === 'temporada' && (
              <aside className="panel card alertas">
                <button className="close" onClick={() => setVerAlertas(false)} aria-label="Cerrar">
                  ×
                </button>
                <div className="seg-mapa modo-alerta" role="group" aria-label="Tipo de alerta">
                  <button className="on">Temporada</button>
                  {serie && <button onClick={() => setModoAlerta('lluvia')}>Lluvia por hora</button>}
                </div>
                <h2>Alertas de temporada</h2>
                <AlertaTemporada zonas={r.zonas} inmuebles={r.inmuebles} onZona={(b) => elegirZona(b)} />
              </aside>
            )}
            {verAlertas && esReto && modoAlerta === 'lluvia' && serie && (
              <AlertaLluvia
                onTemporada={() => setModoAlerta('temporada')}
                serie={serie}
                zonas={reto!.zonas}
                data={reto!.data}
                hogares={hogaresFilas}
                onEnviado={sesion ? (e) => registrarEnvio(sesion, e) : undefined}
                hora={horaLluvia}
                onHora={setHoraLluvia}
                funcionario={funcionario}
                onZona={(b) => elegirZona(b)}
                onCerrar={() => setVerAlertas(false)}
              />
            )}
            {verAlertas && !esReto && (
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
          </Suspense>

          {!esReto && pendiente && (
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
              <input className="buscar" aria-label="Qué está pasando (opcional)" placeholder="Qué está pasando (opcional)" maxLength={200} value={textoRep} onChange={(e) => setTextoRep(e.target.value)} />
              <button className="run" onClick={guardarReporte}>
                Enviar reporte
              </button>
            </div>
          )}

          {/* Leyenda minimalista en 1 sola línea para no tapar el mapa */}
          {!verAlertas && (
            <div className={`leyenda-mini card ${zona ? 'con-panel' : ''}`}>
              {(['critico', 'alto', 'medio', 'bajo'] as const).map((n) => (
                <span key={n} className={`lv ${n}`}>
                  {NIVEL_LABEL[n]}
                </span>
              ))}
              {esReto && (
                <>
                  <span className="ley-i">
                    <i className="ley-zona-alta" /> Zona afectada
                  </span>
                  <span className="ley-i">
                    <i className="ley-arroyo" /> Cauce
                  </span>
                </>
              )}
              {despues && <span className="lv bajo-ring">Baja de nivel</span>}
            </div>
          )}

          {data.length === 0 && fuente !== 'cargando' && (
            <div className="map-estado">
              <b>No hay datos para mostrar</b>
              <span>Carga un GeoJSON o CSV en la pestaña «Datos».</span>
            </div>
          )}
          <Suspense fallback={null}>
            {esReto && (
              <Asistente
                contexto={{
                  plan: r,
                  presupuesto,
                  pct: costoTotal > 0 ? (presupuesto / costoTotal) * 100 : pct,
                  simular: (p) => evaluar(datos, { ...base, presupuesto: (costoTotal * p) / 100 }),
                  alertasLluvia,
                  horaLluvia: serie?.horas[horaLluvia] ?? '',
                  proyectar: (año) => {
                    if (!climaD) return null
                    const p = proyectarAño(proyeccionDe(climaD), año)
                    const res = resolverClima(climaD, clim, { tipo: 'proyeccion', año })
                    return { mult: p.mult, detalle: res.detalle, plan: evaluar(datos, { ...base, clima: p.mult, presupuesto }) }
                  },
                }}
              />
            )}
            {zona && (
              <ZonePanel
                onVisita={sesion && funcionario ? guardarVisita : undefined}
                onAgendarEnCampo={() => setVistaPrincipal('campo')}
                ejecutado={despues}
                zona={zona}
                inmueble={funcionario ? inmueble : null}
                publico={!funcionario}
                posicion={inmueble ? pos.get(inmueble.inmueble.id) : undefined}
                pesos={pesos}
                unidad={unidad}
                reportes={reportesZona}
                onBorrarReporte={(id) => setReportes((rs) => rs.filter((x) => x.id !== id))}
                alerta={enAlerta.find((a) => a.barrio === zona.barrio)?.nivel}
                onClose={() => elegirZona(null)}
              />
            )}
          </Suspense>
        </div>
      </div>
      )}
      {verLogin && <Login onEntrar={entrar} onDemo={entrarPrueba} onCerrar={() => setVerLogin(false)} />}
    </div>
  )
}
