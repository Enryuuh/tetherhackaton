import { Fragment, useEffect, useMemo, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import { AMENAZAS, AMENAZA_LABEL, MEDIDA_COLOR, MEDIDA_LABEL, NIVEL_LABEL, type Amenaza, type Inmueble, type Medida } from './data/schema'
import { cargarArchivo, cargarDatos } from './data/adapter'
import { evaluar, posiciones, principalesFactores, soloMonitoreo, type InmuebleEvaluado, type ResultadoPlan, type Zona } from './model/prioritize'
import { aplicarVisitas, cargarReto, type DatosRetoCargados, type Fila } from './data/reto'
import { actualizarCitaSupabase, cerrarSesion, crearCitaSupabase, esFuncionario, iniciarSesion, leerCitas, leerHogares, leerVisitas, registrarEnvio, registrarVisita, sesionGuardada, supabaseConfigurado, type Cita, type Sesion, type Visita } from './data/supabase'
import CampoPanel from './components/CampoPanel'
import Login from './components/Login'
import { costeoReto, COMUNICAR_POR_HOGAR, FRENTE_LOTE_M, leerCostos } from './model/costeoReto'
import { armarSerie, horasConAlerta, zonasEnAlerta } from './model/lluvia'
import { claveZona } from './data/schema'
import Indicadores from './components/Indicadores'
import ListaInmuebles from './components/ListaInmuebles'
import LimpiezaPanel from './components/LimpiezaPanel'
import AlertaLluvia from './components/AlertaLluvia'
import { ETIQUETA_VARIABLE } from './components/etiquetas'
import { AMENAZA_BASE, SIN_DATO, VULN_ESTADO, VULN_MATERIAL } from './model/risk'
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

/** Zonas que consumen presupuesto (vigilar sin críticos no cuesta nada al plan). */
const cuesta = (z: Zona) => !soloMonitoreo(z)

export default function App() {
  const [data, setData] = useState<Inmueble[]>([])
  const [fuente, setFuente] = useState<'cargando' | 'real' | 'semilla' | 'archivo' | 'reto'>('cargando')
  // Conjunto de datos: el sample oficial del reto (por defecto) o los datos reales de Barranquilla
  const [dataset, setDataset] = useState<'reto' | 'ciudad'>('reto')
  // Rol: el funcionario ve inmuebles y hogares; la consulta pública solo cifras por zona (Ley 1581 de 2012)
  const [rol, setRol] = useState<'funcionario' | 'publico'>('funcionario')
  const [reto, setReto] = useState<DatosRetoCargados | null>(null)
  const [pestana, setPestana] = useState<'zonas' | 'inmuebles' | 'campo'>('zonas')
  const [horaLluvia, setHoraLluvia] = useState(0)
  // Sesión de funcionario (Supabase): con ella se leen las filas de hogares, visitas y citas de campo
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
  const agendarCita = async (c: Omit<Cita, 'id' | 'estado'>) => {
    if (sesion) {
      try {
        const creada = await crearCitaSupabase(sesion, c)
        setCitas((cs) => [creada, ...cs])
        return
      } catch {
        // si la migración citas aún no está aplicada en Supabase, guarda en respaldo local
      }
    }
    const local: Cita = { id: Date.now(), ...c, estado: 'agendada' }
    setCitas((cs) => [local, ...cs])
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
  // Sin Supabase configurado (o sin conexión) el rol funcionario funciona en modo demo, sin filas de hogares
  useEffect(() => {
    if (supabaseConfigurado && !sesion) setRol('publico')
  }, [sesion])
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
  const salir = () => (cerrarSesion(), setSesion(null), setRol('publico'), setInmSel(null), setPestana('zonas'))
  const guardarVisita = async (v: Visita) => {
    if (!sesion) throw new Error('Inicia sesión como funcionario')
    const nueva = await registrarVisita(sesion, v)
    setVisitas((vs) => [...vs, { ...v, id: nueva?.id }])
  }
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
  // Las visitas de campo actualizan estado y material antes de calcular el riesgo
  const datos = useMemo(() => aplicarVisitas(data, visitas), [data, visitas])
  const amenazas = useMemo(() => new Set<Amenaza>(filtro === 'todas' ? AMENAZAS : [filtro]), [filtro])
  const clim = useMemo(() => (climaD ? climatologia(climaD) : []), [climaD])
  const climaRes = useMemo(() => resolverClima(climaD, clim, modoClima), [climaD, clim, modoClima])
  // El sample del reto trae su propia lluvia (alerta por umbral); el clima NASA POWER es de Barranquilla
  const clima = esReto ? undefined : climaRes.mult
  const base = { pesos, amenazas, clima, vulnerabilidad: 'relativa' as const, costeo: esReto ? costeo : undefined }
  const costoTotal = useMemo(
    () => evaluar(datos, { ...base, presupuesto: Infinity }).totales.costoPlan,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datos, pesos, amenazas, clima, costeo, esReto],
  )
  // Al cargar un dataset: si el 25 % no financia ni la primera zona, arrancar en el primer atajo que sí
  const primeraZona = useMemo(() => {
    const zs = evaluar(datos, { ...base, presupuesto: Infinity }).zonas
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
    () => evaluar(datos, { ...base, presupuesto }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datos, pesos, presupuesto, amenazas, clima, costeo, esReto],
  )
  const pos = useMemo(() => posiciones(r.inmuebles), [r.inmuebles])
  const t = r.totales
  const criticaBaja = t.criticosDespues < t.criticosAntes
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

  const subir = async (f: File | undefined) => {
    if (!f) return
    try {
      const d = await cargarArchivo(f)
      if (!d.length) throw new Error('sin filas válidas')
      setData(d)
      setFuente('archivo')
      setArchivo(f.name)
      setReto(null)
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
        : fuente === 'reto'
          ? `Sample del reto (sintético): ${data.length.toLocaleString('es-CO')} inmuebles limpios, ${data.reduce((a, i) => a + i.personas, 0).toLocaleString('es-CO')} personas en ${r.zonas.length} zonas de amenaza`
        : fuente === 'archivo'
          ? `Archivo ${archivo}: ${data.length.toLocaleString('es-CO')} inmuebles`
          : `Datos semilla sintéticos de demostración: ${data.length.toLocaleString('es-CO')} inmuebles`

  return (
    <div className="app">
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
        <div className="fuente">
          <span className={`dot ${fuente === 'semilla' ? 'aviso' : ''}`} /> {textoFuente}
          {clima && <span className="tag">{climaRes.titulo}</span>}
        </div>
        <div className="selectores">
          <div className="seg-mapa" role="group" aria-label="Datos">
            <span className="muted">Datos</span>
            <button className={dataset === 'reto' ? 'on' : ''} aria-pressed={dataset === 'reto'} onClick={() => setDataset('reto')}>
              Sample del reto
            </button>
            <button className={dataset === 'ciudad' ? 'on' : ''} aria-pressed={dataset === 'ciudad'} onClick={() => setDataset('ciudad')}>
              Barranquilla real
            </button>
          </div>
          <div className="seg-mapa" role="group" aria-label="Rol">
            <span className="muted">Rol</span>
            <button
              className={funcionario ? 'on' : ''}
              aria-pressed={funcionario}
              onClick={() => (supabaseConfigurado && !sesion ? setVerLogin(true) : setRol('funcionario'))}
              title={supabaseConfigurado ? 'Requiere iniciar sesión' : 'Modo demo: Supabase no está configurado'}
            >
              Funcionario
            </button>
            <button className={!funcionario ? 'on' : ''} aria-pressed={!funcionario} onClick={() => (setRol('publico'), setInmSel(null), setPestana('zonas'))}>
              Consulta pública
            </button>
            {sesion && (
              <button onClick={salir} title={sesion.email}>
                Salir
              </button>
            )}
          </div>
          {funcionario && (
            <span className="small muted">
              {sesion ? `Sesión: ${sesion.email} · ${hogaresFilas.length.toLocaleString('es-CO')} hogares, ${visitas.length} visitas` : 'Modo demo sin sesión: sin filas de hogares'}
              {errorSb && <b className="aviso-dato"> {errorSb}</b>}
            </span>
          )}
        </div>
      </header>

      <div className="main">
        <div className="left-col">
          <KeyAnswers r={r} despues={despues} unidad={unidad} onZona={(b) => elegirZona(b)} />
          <aside className="side card">
          {esReto ? (
            <section className="paso">
              <h3>
                <span className="n">1</span> Datos cargados y limpiados
              </h3>
              <span className="small">
                {reto!.informe.duplicados.length} duplicados, {reto!.informe.coordenadasInvertidas.length} coordenadas invertidas,{' '}
                {reto!.informe.barriosCorregidos.reduce((a, b) => a + b.filas, 0)} barrios en mayúsculas, {reto!.informe.vaciosMaterial.length + reto!.informe.vaciosEstado.length} vacíos y{' '}
                {reto!.informe.construccionesNuevas} construcciones de 2026: todo tratado.
              </span>
              <details className="supuestos">
                <summary>Ver qué se hizo con cada error</summary>
                <LimpiezaPanel inf={reto!.informe} />
              </details>
            </section>
          ) : (
            <section className="paso">
              <h3>
                <span className="n">1</span> ¿Qué temporada?
              </h3>
              <ClimaPanel d={climaD} clim={clim} modo={modoClima} onModo={setModoClima} resultado={climaRes} />
            </section>
          )}

          <section className="paso">
            <h3>
              <span className="n">2</span> ¿Qué amenaza?
            </h3>
            <div className="seg cuatro" role="group" aria-label="Amenaza">
              {(['todas', ...AMENAZAS] as FiltroAmenaza[]).map((a) => (
                <button key={a} className={filtro === a ? 'on' : ''} onClick={() => setFiltro(a)}>
                  {a === 'todas' ? 'Todas' : CORTO[a]}
                  <small>{(conteoAmenaza[a] ?? 0).toLocaleString('es-CO')}</small>
                </button>
              ))}
            </div>
            <span className="small muted">
              {filtro === 'todas' ? `Número de ${fem ? 'manzanas expuestas' : 'inmuebles expuestos'} a cada amenaza.` : `Solo ${AMENAZA_LABEL[filtro].toLowerCase()}: el plan se recalcula con esa amenaza.`}
            </span>
          </section>

          <section className="paso">
            <h3>
              <span className="n">3</span> ¿Cuánto presupuesto hay?
            </h3>
            <div className="pres">
              <b>{fmtCOP(presupuesto)}</b>
              <span className="muted small">{pct}% de lo que cuesta atender todo ({fmtCOP(costoTotal)})</span>
            </div>
            <input type="range" min={0} max={100} step={1} value={pct} onChange={(e) => setPct(+e.target.value)} aria-label="Presupuesto en porcentaje" />
            <div className="row gap">
              {[10, 25, 50, 100].map((p) => (
                <button key={p} className={`pill ${pct === p ? 'on' : ''}`} onClick={() => setPct(p)}>
                  {p}%
                </button>
              ))}
            </div>
            <div className="alcanza small">
              Alcanza para <b>{plural(r.totales.zonasEnPlan, 'zona')}</b> con <b>{fem ? plural(criticosAtendidos, 'manzana crítica', 'manzanas críticas') : plural(criticosAtendidos, 'inmueble crítico', 'inmuebles críticos')}</b>.
              {siguiente && (
                <span className="muted">
                  {' '}
                  La siguiente, #{siguiente.orden} {siguiente.barrio}, cuesta {fmtCOP(siguiente.costo)}.
                </span>
              )}
            </div>
            {!esReto && <QuienPaga f={fin} />}
          </section>

          <section className="paso">
            <h3>Indicadores y metas</h3>
            <Indicadores r={r} despues={despues} conHogares={esReto} />
          </section>

          <section className="paso grow">
            <div className="row between">
              <h3>Orden de intervención</h3>
              <span className="row gap">
                <button className="btn" onClick={() => exportarCSV(r)} title="Descargar el plan por zona">
                  ⬇ Plan
                </button>
                {funcionario && (
                  <button className="btn" onClick={() => exportarResultados(r, pos, fisica)} title="Descargar id_inmueble, puntaje, nivel y posición">
                    ⬇ Resultados
                  </button>
                )}
              </span>
            </div>
            {funcionario && (
              <div className="seg cuatro pestanas" role="tablist">
                <button role="tab" aria-selected={pestana === 'zonas'} className={pestana === 'zonas' ? 'on' : ''} onClick={() => setPestana('zonas')}>
                  Zonas<small>{r.zonas.length}</small>
                </button>
                <button role="tab" aria-selected={pestana === 'inmuebles'} className={pestana === 'inmuebles' ? 'on' : ''} onClick={() => setPestana('inmuebles')}>
                  {fem ? 'Manzanas' : 'Inmuebles'}
                  <small>{r.inmuebles.length.toLocaleString('es-CO')}</small>
                </button>
                <button role="tab" aria-selected={pestana === 'campo'} className={pestana === 'campo' ? 'on' : ''} onClick={() => setPestana('campo')}>
                  Campo
                  <small>{citas.length ? `${citas.length} citas` : 'Agenda'}</small>
                </button>
              </div>
            )}
            {funcionario && pestana === 'campo' ? (
              <CampoPanel inmuebles={r.inmuebles} hogares={hogaresFilas} citas={citas} seleccionado={inmSel} onSelect={(z, id) => elegirZona(z, id)} onAgendar={agendarCita} onActualizarCita={actualizarCita} />
            ) : funcionario && pestana === 'inmuebles' ? (
              <ListaInmuebles inmuebles={r.inmuebles} posicion={pos} pesoFisica={fisica} despues={despues} seleccionado={inmSel} onSelect={(z, id) => elegirZona(z, id)} />
            ) : (
            <>
            <div className="row gap">
              <input className="buscar" type="search" placeholder={esReto ? 'Buscar zona…' : 'Buscar barrio…'} value={buscar} onChange={(e) => setBuscar(e.target.value)} />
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
                </Fragment>
              ))}
              {!visibles.length && <li className="muted small">Ninguna zona coincide.</li>}
            </ol>
            </>
            )}
          </section>

          <details className="supuestos">
            <summary>Ajustes avanzados y supuestos</summary>
            <label className="ctl">
              <span>¿Qué pesa más en la vulnerabilidad?</span>
              <input type="range" min={0} max={1} step={0.05} value={fisica} onChange={(e) => setFisica(+e.target.value)} />
              <span className="row between small">
                <span>Estado de la vivienda {Math.round(fisica * 100)}%</span>
                <span>Condición del hogar {Math.round((1 - fisica) * 100)}%</span>
              </span>
            </label>
            <label className="btn">
              ⬆ Cargar otros datos (GeoJSON o CSV)
              <input type="file" accept=".geojson,.json,.csv" hidden onChange={(e) => subir(e.target.files?.[0])} />
            </label>
            {esReto && (
              <>
                <p>
                  <b>Modelo con el sample</b>. Amenaza = nivel del sitio (alta {AMENAZA_BASE.alta}, media {AMENAZA_BASE.media}, baja {AMENAZA_BASE.baja}) ± 0,10 según la
                  distancia al cauce (inundación), la pendiente (deslizamiento) o la distancia a la vegetación (incendio) + hasta 0,05 por los eventos de la zona
                  (2015–2026). Vf = material 25% (concreto {VULN_MATERIAL['Bloque/concreto']}, madera {VULN_MATERIAL.Madera}, recuperados 1) + estado 25% (bueno{' '}
                  {VULN_ESTADO.Bueno}, malo 1) + informalidad 15% + sin alcantarillado o muro 10% + pisos 10% + eventos previos 15%. Vs = menores de 5 y adultos mayores 25% +
                  discapacidad 15% + SISBÉN 25% (A=1 … D=0,1) + tenencia insegura 10% + hacinamiento 15% + estrato 10%. Un dato vacío vale {SIN_DATO} y pide visita.
                </p>
                <p>
                  <b>Costos del sample</b> (ficticios): reubicar una vivienda VIS por hogar; mitigar = canalización del cauce en la franja alta (inundación), {FRENTE_LOTE_M} m de
                  muro y drenaje por inmueble (ladera) o franja cortafuego por hectárea alta (incendio), más mejoramiento estructural si el estado es malo o sin dato y una
                  visita técnica. Comunicar ${Math.round(COMUNICAR_POR_HOGAR * 1e6).toLocaleString('es-CO')} por hogar (supuesto del equipo). Vigilar = visita a las construcciones
                  nuevas sin visita.
                </p>
              </>
            )}
            <p>
              <b>Riesgo</b> = 100 × Amenaza × (w·Vf + (1−w)·Vs). Vf (vivienda) y Vs (hogar) se expresan como percentil frente al resto de la ciudad, para que la
              escala use todo el rango aunque los datos vengan agregados por manzana. Con temporada, la amenaza se multiplica por 0,6 a 1,4 según el percentil
              histórico de lluvia, calor y días secos (NASA POWER, 2001–2026). Niveles: bajo &lt;25, medio 25–50, alto 50–75, crítico ≥75.
            </p>
            {fuente === 'real' && (
              <p>
                <b>Datos</b>: inundación y deslizamiento salen de los mapas oficiales del POT (U-11 y U-10, Decreto 0893 de 2024). El incendio es un indicador
                hecho con focos satelitales (NASA FIRMS) y vegetación (ESA WorldCover), porque no hay mapa oficial. Personas y hogares vienen del censo DANE 2018 por
                manzana; el estado de la vivienda y la informalidad son estimados a partir del censo (servicios, pobreza) y OpenStreetMap. Las «Áreas en riesgo» y los arroyos canalizados del Distrito solo se usan como contraste y contexto: no entran en la fórmula.
                Detalle y licencias en <code>public/data/real/FUENTES.md</code>.
              </p>
            )}
            <p>
              <b>Prioridad</b>: primero va la zona con más gente en más peligro (suma de riesgo × personas de sus manzanas). Se financian zonas en ese orden estricto hasta que la siguiente no alcance
              (más presupuesto nunca da peor resultado). Los críticos de zonas en vigilar o comunicar reciben mitigación puntual.
            </p>
            <p>
              <b>Efectos</b>: mitigar baja la amenaza {Math.round(REDUCCION_AMENAZA_MITIGAR.inundacion * 100)}% (inundación),{' '}
              {Math.round(REDUCCION_AMENAZA_MITIGAR.deslizamiento * 100)}% (deslizamiento), {Math.round(REDUCCION_AMENAZA_MITIGAR.incendio * 100)}% (incendio);
              comunicar baja la vulnerabilidad social {Math.round(REDUCCION_VS_COMUNICAR * 100)}%; reubicar retira {Math.round(REDUCCION_REUBICAR * 100)}% de la exposición.
            </p>
            {!esReto && <p>
              <b>Costos referenciales por hogar</b>: reubicar {fmtCOP(COSTO_UNITARIO.reubicar)}, mitigar {fmtCOP(COSTO_UNITARIO.mitigar)}, comunicar{' '}
              ${Math.round(COSTO_UNITARIO.comunicar * 1e6).toLocaleString('es-CO')}. Son supuestos del equipo para ordenar las zonas, no presupuesto oficial: ninguno está verificado todavía
              (<code>docs/investigacion/costos.md</code>). Como referencia, el tope de la vivienda de interés social en Barranquilla es 150 salarios mínimos
              (Decreto 1467 de 2019), unos {fmtCOP(150 * 1.750905)} con el mínimo de 2026 ($1.750.905, Decreto 1469 de 2025).
            </p>}
          </details>
          </aside>
        </div>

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
            capasCiudad={!esReto}
            amenaza={esReto ? reto!.geo : null}
            publico={!funcionario}
            datasetId={`${fuente}-${archivo}`}
          />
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
          {verAlertas && esReto && serie && (
            <AlertaLluvia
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
                {esReto ? (
                  <>
                    <span className="ley-i">
                      <i className="ley-zona-alta" />
                      Franja de amenaza alta (sample)
                    </span>
                    <span className="ley-i">
                      <i className="ley-arroyo" />
                      Cauce que se desborda
                    </span>
                  </>
                ) : (
                <>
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
                </>
                )}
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
          {verLogin && <Login onEntrar={entrar} onDemo={() => (setRol('funcionario'), setVerLogin(false))} onCerrar={() => setVerLogin(false)} />}
          {zona && <ZonePanel onVisita={sesion && funcionario ? guardarVisita : undefined} zona={zona} inmueble={funcionario ? inmueble : null} publico={!funcionario} posicion={inmueble ? pos.get(inmueble.inmueble.id) : undefined} pesos={pesos} unidad={unidad} reportes={reportesZona} onBorrarReporte={(id) => setReportes((rs) => rs.filter((x) => x.id !== id))} alerta={enAlerta.find((a) => a.barrio === zona.barrio)?.nivel} onClose={() => elegirZona(null)} />}
        </div>
      </div>

      <section className="comparativa card">
        <div className="eyebrow"><span className="qn">3</span> Comparativa antes y despu&eacute;s del plan</div>
        <table className="comparativa-table">
          <thead>
            <tr>
              <th>Indicador</th>
              <th>Antes del plan</th>
              <th>Despu&eacute;s del plan</th>
              <th>Cambio</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Zonas en el plan</td>
              <td>0</td>
              <td>{t.zonasEnPlan}</td>
              <td className="delta">{t.zonasEnPlan} m&aacute;s</td>
            </tr>
            <tr>
              <td>Manzanas/Inmuebles cr&iacute;ticos</td>
              <td>{t.criticosAntes}</td>
              <td>{t.criticosDespues}</td>
              <td className={criticaBaja ? 'delta mejora' : 'delta igual'}>{t.criticosQueBajan} menos</td>
            </tr>
            <tr>
              <td>Personas en riesgo</td>
              <td>{Math.round(t.personasRiesgoAntes).toLocaleString('es-CO')}</td>
              <td>{Math.round(t.personasRiesgoDespues).toLocaleString('es-CO')}</td>
              <td className="delta">{Math.round(t.personasRiesgoAntes - t.personasRiesgoDespues).toLocaleString('es-CO')} menos</td>
            </tr>
            <tr>
              <td>Inversi&oacute;n estimada</td>
              <td>—</td>
              <td>{fmtCOP(t.costoPlan)}</td>
              <td className="delta">presupuesto asignado</td>
            </tr>
          </tbody>
        </table>
        <p className="nota-comparativa">Los c&aacute;lculos usan riesgo = 100 × A × (w·Vf + (1−w)·Vs). Niveles: bajo &lt;25, medio 25–50, alto 50–75, cr&iacute;tico ≥75.</p>
      </section>


    </div>
  )
}
