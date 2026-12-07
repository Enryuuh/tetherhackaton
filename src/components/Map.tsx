import { useEffect, useRef, useState } from 'react'
import {
  LngLatBounds,
  Map as MLMap,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type MapGeoJSONFeature,
  type MapMouseEvent,
} from 'maplibre-gl'
import type { ExpressionSpecification, FilterSpecification } from '@maplibre/maplibre-gl-style-spec'
import type { FeatureCollection } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
// El worker de MapLibre 6 se resuelve con una URL relativa que el build de Vite no copia:
// lo importamos como asset para que exista en dist/ (si no, el mapa no carga en Vercel).
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
setWorkerUrl(workerUrl)
import { AMENAZA_LABEL, MEDIDA_LABEL, NIVEL_COLOR, NIVEL_LABEL, type Amenaza, type Medida, type Nivel } from '../data/schema'
import type { InmuebleEvaluado, Zona } from '../model/prioritize'
import { nivelDe } from '../model/risk'
import { TIPO_REPORTE_LABEL, type Reporte } from '../data/reportes'

interface Props {
  inmuebles: InmuebleEvaluado[]
  zonas: Zona[]
  despues: boolean
  zonaSel: string | null
  inmuebleSel: string | null
  onSelect: (barrio: string, id: string | null) => void
  /** Polígonos de barrios (opcional): pinta toda la ciudad, también los barrios sin datos */
  barrios?: FeatureCollection | null
  /** Barrios en alerta temprana (contorno rojo/naranja) */
  alerta?: { barrio: string; nivel: 'naranja' | 'roja' }[]
  reportes?: Reporte[]
  /** Modo reporte: el clic en el mapa marca la ubicación del reporte */
  modoReporte?: boolean
  onReportar?: (lon: number, lat: number) => void
}

const ESTILO = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
const TRANSICION = { duration: 900, delay: 0 }
// El radio crece con las personas del punto (propiedad r, relativa a la mediana de la ciudad)
const RADIO: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 11, ['*', 1.6, ['get', 'r']], 14, ['*', 4.5, ['get', 'r']], 17, ['*', 10, ['get', 'r']]]
const RADIO_HALO: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 11, ['+', 2.5, ['*', 2.2, ['get', 'r']]], 14, ['+', 3.5, ['*', 5, ['get', 'r']]], 17, ['+', 4, ['*', 10, ['get', 'r']]]]
const VACIO: FeatureCollection = { type: 'FeatureCollection', features: [] }
const COLOR_SIN = '#64748b'

const colorBarrio = (prop: 'nivelA' | 'nivelD'): ExpressionSpecification => [
  'match',
  ['get', prop],
  'critico',
  NIVEL_COLOR.critico,
  'alto',
  NIVEL_COLOR.alto,
  'medio',
  NIVEL_COLOR.medio,
  'bajo',
  NIVEL_COLOR.bajo,
  COLOR_SIN,
]

const colorPorNivel = (prop: 'antes' | 'despues'): ExpressionSpecification => [
  'match',
  ['get', prop],
  'critico',
  NIVEL_COLOR.critico,
  'alto',
  NIVEL_COLOR.alto,
  'medio',
  NIVEL_COLOR.medio,
  NIVEL_COLOR.bajo,
]

const EXPUESTO: FilterSpecification = ['==', ['get', 'expuesto'], 1]
const BAJARON: FilterSpecification = ['all', EXPUESTO, ['==', ['get', 'antes'], 'critico'], ['!=', ['get', 'despues'], 'critico']]

function mediana(v: number[]) {
  if (!v.length) return 1
  const o = [...v].sort((a, b) => a - b)
  return o[Math.floor(o.length / 2)] || 1
}

function aGeoJSON(items: InmuebleEvaluado[]): FeatureCollection {
  const med = mediana(items.map((e) => e.inmueble.personas))
  return {
    type: 'FeatureCollection',
    features: items.map((e) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [e.inmueble.lon, e.inmueble.lat] },
      properties: {
        id: e.inmueble.id,
        barrio: e.inmueble.barrio,
        amenaza: e.inmueble.amenaza_tipo,
        medida: e.medida,
        enPlan: e.enPlan ? 1 : 0,
        antes: e.riesgo.nivel,
        despues: e.nivelDespues,
        score: Math.round(e.riesgo.score),
        scoreD: Math.round(e.scoreDespues),
        personas: e.inmueble.personas,
        r: Math.max(0.7, Math.min(1.5, Math.sqrt(e.inmueble.personas / med))),
        expuesto: e.inmueble.amenaza_tipo !== 'ninguna' ? 1 : 0,
      },
    })),
  }
}

function etiquetas(zonas: Zona[], items: InmuebleEvaluado[]): FeatureCollection {
  const acc = new Map<string, { lon: number; lat: number; n: number }>()
  for (const e of items) {
    const a = acc.get(e.inmueble.barrio) ?? { lon: 0, lat: 0, n: 0 }
    a.lon += e.inmueble.lon
    a.lat += e.inmueble.lat
    a.n++
    acc.set(e.inmueble.barrio, a)
  }
  return {
    type: 'FeatureCollection',
    features: zonas
      .filter((z) => acc.has(z.barrio))
      .map((z) => {
        const a = acc.get(z.barrio)!
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [a.lon / a.n, a.lat / a.n] },
          properties: { barrio: z.barrio, label: `${z.orden}. ${z.barrio}`, orden: z.orden, enPlan: z.enPlan ? 1 : 0 },
        }
      }),
  }
}

/**
 * Une los polígonos de barrio con el resultado del plan.
 * nivelA / nivelD: nivel del riesgo promedio de las manzanas expuestas, antes y después.
 * 'sin' = barrio con datos pero sin amenaza registrada; 'nodata' = barrio sin datos.
 */
function barriosConRiesgo(barrios: FeatureCollection | null | undefined, zonas: Zona[], items: InmuebleEvaluado[]): FeatureCollection {
  if (!barrios) return VACIO
  const acc = new Map<string, { a: number; d: number; n: number }>()
  for (const e of items) {
    if (e.inmueble.amenaza_tipo === 'ninguna') continue
    const x = acc.get(e.inmueble.barrio) ?? { a: 0, d: 0, n: 0 }
    x.a += e.riesgo.score
    x.d += e.scoreDespues
    x.n++
    acc.set(e.inmueble.barrio, x)
  }
  const zonaDe = new Map(zonas.map((z) => [z.barrio, z]))
  return {
    type: 'FeatureCollection',
    features: barrios.features.map((f) => {
      const barrio = String(f.properties?.barrio ?? '')
      const z = zonaDe.get(barrio)
      const x = acc.get(barrio)
      const nivelA = !z ? 'nodata' : x ? nivelDe(x.a / x.n) : 'sin'
      const nivelD = !z ? 'nodata' : x ? nivelDe(x.d / x.n) : 'sin'
      return {
        ...f,
        properties: {
          barrio,
          localidad: f.properties?.localidad ?? '',
          nivelA,
          nivelD,
          scoreA: x ? Math.round(x.a / x.n) : 0,
          scoreD: x ? Math.round(x.d / x.n) : 0,
          orden: z?.orden ?? 0,
          enPlan: z?.enPlan ? 1 : 0,
          medida: z?.medida ?? '',
          criticos: z?.niveles.critico ?? 0,
          criticosD: z?.nivelesDespues.critico ?? 0,
          puntos: z?.n ?? 0,
        },
      }
    }),
  }
}

function htmlBarrio(p: Record<string, unknown>, despues: boolean): string {
  const head = `<div class="tt-head"><b>${esc(String(p.barrio))}</b><span>${esc(String(p.localidad ?? ''))}</span></div>`
  if (p.nivelA === 'nodata') return `<div class="tt">${head}<div class="tt-sub">Sin datos del censo para este barrio</div></div>`
  if (p.nivelA === 'sin')
    return `<div class="tt">${head}<div class="tt-sub">Sin amenaza registrada · ${p.puntos} manzanas · prioridad #${p.orden}</div></div>`
  const n = (despues ? p.nivelD : p.nivelA) as Nivel
  const s = despues ? p.scoreD : p.scoreA
  const crit = despues ? p.criticosD : p.criticos
  return `<div class="tt">${head}
    <div class="tt-row"><span class="tt-chip" style="background:${NIVEL_COLOR[n]}">Riesgo promedio ${s} · ${NIVEL_LABEL[n]}</span></div>
    <div class="tt-sub">Prioridad #${p.orden} · ${MEDIDA_LABEL[p.medida as Medida]}${p.enPlan === 1 ? ' (en el plan)' : ''} · ${crit} crítico(s)</div>
  </div>`
}

function aReportes(rs: Reporte[] = []): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: rs.map((r) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      properties: { id: r.id, barrio: r.barrio, tipo: TIPO_REPORTE_LABEL[r.tipo], texto: r.texto, fecha: r.fecha.slice(0, 10) },
    })),
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

function htmlTooltip(p: Record<string, unknown>, despues: boolean): string {
  const antes = p.antes as Nivel
  const desp = p.despues as Nivel
  const chip = (n: Nivel, s: unknown) => `<span class="tt-chip" style="background:${NIVEL_COLOR[n]}">${s} · ${NIVEL_LABEL[n]}</span>`
  const cambio = despues && p.enPlan === 1 && p.scoreD !== p.score
  return `<div class="tt">
    <div class="tt-head"><b>${esc(String(p.barrio))}</b><span>${esc(String(p.id))}</span></div>
    <div class="tt-row">${chip(antes, p.score)}${cambio ? ` → ${chip(desp, p.scoreD)}` : ''}</div>
    <div class="tt-sub">${AMENAZA_LABEL[p.amenaza as Amenaza]} · ${p.personas} personas · ${MEDIDA_LABEL[p.medida as Medida]}</div>
  </div>`
}

/** Feature más cercano al cursor dentro de una tolerancia en píxeles. */
function masCercano(map: MLMap, ev: MapMouseEvent, capas: string[], tol = 7): MapGeoJSONFeature | null {
  const { x, y } = ev.point
  const capasExistentes = capas.filter((c) => map.getLayer(c))
  if (!capasExistentes.length) return null
  const fs = map.queryRenderedFeatures([[x - tol, y - tol], [x + tol, y + tol]], { layers: capasExistentes })
  let mejor: MapGeoJSONFeature | null = null
  let dMin = Infinity
  for (const f of fs) {
    const c = (f.geometry as unknown as { coordinates: [number, number] }).coordinates
    const p = map.project(c)
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < dMin) ((dMin = d), (mejor = f))
  }
  return mejor
}

export default function MapView({ inmuebles, zonas, despues, zonaSel, inmuebleSel, onSelect, barrios, alerta = [], reportes = [], modoReporte = false, onReportar }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const listo = useRef(false)
  const pendientes = useRef<(() => void)[]>([])
  const cuandoListo = (fn: () => void) => (listo.current ? fn() : pendientes.current.push(fn))
  const encuadrado = useRef(0)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(false)

  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const datosRef = useRef({ inmuebles, zonas, despues, barrios, reportes })
  datosRef.current = { inmuebles, zonas, despues, barrios, reportes }
  const reporteRef = useRef({ modoReporte, onReportar })
  reporteRef.current = { modoReporte, onReportar }

  useEffect(() => {
    const map = new MLMap({
      container: ref.current!,
      style: ESTILO,
      center: [-74.805, 10.97],
      zoom: 12.2,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    const tooltip = new Popup({ closeButton: false, closeOnClick: false, offset: 10, className: 'tt-popup', maxWidth: '260px' })

    map.on('error', () => setError((e) => e || !map.loaded()))
    map.on('load', () => {
      const d = datosRef.current
      map.addSource('inmuebles', { type: 'geojson', data: aGeoJSON(d.inmuebles) })
      map.addSource('zonas', { type: 'geojson', data: etiquetas(d.zonas, d.inmuebles) })
      map.addSource('barrios', { type: 'geojson', data: barriosConRiesgo(d.barrios, d.zonas, d.inmuebles) })

      // Barrios: relleno por riesgo promedio (toda la ciudad queda pintada, incluso sin datos)
      map.addLayer({
        id: 'barrios-fill',
        type: 'fill',
        source: 'barrios',
        paint: {
          'fill-color': colorBarrio('nivelA'),
          'fill-color-transition': TRANSICION,
          'fill-opacity': ['match', ['get', 'nivelA'], 'nodata', 0.04, 'sin', 0.1, 0.2],
        },
      })
      map.addLayer({
        id: 'barrios-line',
        type: 'line',
        source: 'barrios',
        filter: ['!=', ['get', 'nivelA'], 'nodata'],
        paint: { 'line-color': '#5b7694', 'line-width': 0.6, 'line-opacity': 0.55 },
      })
      map.addLayer({
        id: 'barrios-nodata',
        type: 'line',
        source: 'barrios',
        filter: ['==', ['get', 'nivelA'], 'nodata'],
        paint: { 'line-color': '#8ea3b8', 'line-width': 0.8, 'line-opacity': 0.6, 'line-dasharray': [2, 2] },
      })
      map.addLayer({
        id: 'barrios-alerta',
        type: 'line',
        source: 'barrios',
        filter: ['in', ['get', 'barrio'], ['literal', []]],
        paint: { 'line-color': '#ef4444', 'line-width': 2.2, 'line-opacity': 0.9 },
      })
      map.addLayer({
        id: 'barrio-sel',
        type: 'line',
        source: 'barrios',
        filter: ['==', ['get', 'barrio'], ''],
        paint: { 'line-color': '#fcc84a', 'line-width': 2.5 },
      })

      // Inmuebles sin amenaza: contexto tenue
      map.addLayer({
        id: 'sin-amenaza',
        type: 'circle',
        source: 'inmuebles',
        filter: ['==', ['get', 'expuesto'], 0],
        paint: { 'circle-radius': RADIO, 'circle-color': '#64748b', 'circle-opacity': 0.25 },
      })
      // Halo de la zona seleccionada
      map.addLayer({
        id: 'zona-halo',
        type: 'circle',
        source: 'inmuebles',
        filter: ['==', ['get', 'barrio'], ''],
        paint: { 'circle-radius': RADIO_HALO, 'circle-color': '#ffffff', 'circle-opacity': 0.08, 'circle-blur': 0.6 },
      })
      // Antes y después: dos capas con fundido cruzado al ejecutar el plan
      for (const estado of ['antes', 'despues'] as const) {
        map.addLayer({
          id: `riesgo-${estado}`,
          type: 'circle',
          source: 'inmuebles',
          filter: EXPUESTO,
          paint: {
            'circle-radius': RADIO,
            'circle-color': colorPorNivel(estado),
            'circle-opacity': estado === 'antes' ? 0.9 : 0,
            'circle-opacity-transition': TRANSICION,
            'circle-stroke-width': 0,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-opacity': estado === 'antes' ? 1 : 0,
            'circle-stroke-opacity-transition': TRANSICION,
          },
        })
      }
      // Críticos que bajan de nivel: anillo verde al ejecutar el plan
      map.addLayer({
        id: 'bajaron',
        type: 'circle',
        source: 'inmuebles',
        filter: BAJARON,
        paint: {
          'circle-radius': RADIO_HALO,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#2dd4a7',
          'circle-stroke-opacity': 0,
          'circle-stroke-opacity-transition': { duration: 600, delay: 700 },
        },
      })
      // Inmueble seleccionado
      map.addLayer({
        id: 'inmueble-sel',
        type: 'circle',
        source: 'inmuebles',
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': RADIO_HALO,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#fcc84a',
        },
      })
      map.addSource('reportes', { type: 'geojson', data: aReportes(d.reportes) })
      map.addLayer({
        id: 'reportes',
        type: 'circle',
        source: 'reportes',
        paint: { 'circle-radius': 7, 'circle-color': '#a78bfa', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
      })
      map.addLayer({
        id: 'zonas-label',
        type: 'symbol',
        source: 'zonas',
        // Con muchos barrios, a zoom bajo solo se rotulan las zonas del plan y las 12 primeras
        filter: ['any', ['>=', ['zoom'], 14], ['==', ['get', 'enPlan'], 1], ['<=', ['get', 'orden'], 12]],
        layout: {
          'text-field': ['get', 'label'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10.5, 15, 15],
          'text-font': ['Open Sans Bold', 'Noto Sans Bold'],
          'text-offset': [0, -1.6],
          'symbol-sort-key': ['get', 'orden'],
        },
        paint: {
          'text-color': ['case', ['==', ['get', 'enPlan'], 1], '#f1f5f9', '#94a3b8'],
          'text-halo-color': '#08121f',
          'text-halo-width': 1.8,
        },
      })

      const capasClic = ['riesgo-antes', 'sin-amenaza']
      map.on('click', (ev: MapMouseEvent) => {
        const rep = reporteRef.current
        if (rep.modoReporte && rep.onReportar) {
          rep.onReportar(ev.lngLat.lng, ev.lngLat.lat)
          return
        }
        const etiqueta = map.queryRenderedFeatures(ev.point, { layers: ['zonas-label'] })[0]
        const f = masCercano(map, ev, capasClic)
        const poli = map.queryRenderedFeatures(ev.point, { layers: ['barrios-fill'] })[0]
        if (f) onSelectRef.current(String(f.properties.barrio), String(f.properties.id))
        else if (etiqueta) onSelectRef.current(String(etiqueta.properties.barrio), null)
        else if (poli && poli.properties.nivelA !== 'nodata') onSelectRef.current(String(poli.properties.barrio), null)
      })
      map.on('mousemove', (ev: MapMouseEvent) => {
        if (reporteRef.current.modoReporte) {
          map.getCanvas().style.cursor = 'crosshair'
          tooltip.remove()
          return
        }
        const rf = map.queryRenderedFeatures(ev.point, { layers: ['reportes'] })[0]
        if (rf) {
          map.getCanvas().style.cursor = 'pointer'
          const p = rf.properties
          tooltip
            .setLngLat((rf.geometry as unknown as { coordinates: [number, number] }).coordinates)
            .setHTML(`<div class="tt"><div class="tt-head"><b>${esc(String(p.tipo))}</b><span>${esc(String(p.fecha))}</span></div><div class="tt-sub">Reporte ciudadano · ${esc(String(p.barrio))}${p.texto ? ` · ${esc(String(p.texto))}` : ''}</div></div>`)
            .addTo(map)
          return
        }
        const f = masCercano(map, ev, ['riesgo-antes'])
        const etiqueta = !f && map.queryRenderedFeatures(ev.point, { layers: ['zonas-label'] }).length > 0
        const poli = !f ? map.queryRenderedFeatures(ev.point, { layers: ['barrios-fill'] })[0] : undefined
        map.getCanvas().style.cursor = f || etiqueta || (poli && poli.properties.nivelA !== 'nodata') ? 'pointer' : ''
        if (f) {
          tooltip
            .setLngLat((f.geometry as unknown as { coordinates: [number, number] }).coordinates)
            .setHTML(htmlTooltip(f.properties, datosRef.current.despues))
            .addTo(map)
        } else if (poli) {
          tooltip.setLngLat(ev.lngLat).setHTML(htmlBarrio(poli.properties, datosRef.current.despues)).addTo(map)
        } else tooltip.remove()
      })
      map.on('mouseout', () => tooltip.remove())

      listo.current = true
      pendientes.current.splice(0).forEach((fn) => fn())
      map.once('idle', () => setCargando(false))
    })
    return () => {
      listo.current = false
      tooltip.remove()
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Datos
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      ;(map.getSource('inmuebles') as GeoJSONSource | undefined)?.setData(aGeoJSON(inmuebles))
      ;(map.getSource('zonas') as GeoJSONSource | undefined)?.setData(etiquetas(zonas, inmuebles))
      ;(map.getSource('barrios') as GeoJSONSource | undefined)?.setData(barriosConRiesgo(barrios, zonas, inmuebles))
      // Primera carga: encuadrar toda la ciudad
      const n = inmuebles.length
      if (n && encuadrado.current === 0) {
        encuadrado.current = n
        const b = new LngLatBounds()
        inmuebles.forEach((e) => b.extend([e.inmueble.lon, e.inmueble.lat]))
        map.fitBounds(b, { padding: 30, duration: 0 })
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inmuebles, zonas, barrios])

  // Antes / después: fundido cruzado
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      map.setPaintProperty('riesgo-antes', 'circle-opacity', despues ? 0 : 0.9)
      map.setPaintProperty('riesgo-antes', 'circle-stroke-opacity', despues ? 0 : 1)
      map.setPaintProperty('riesgo-despues', 'circle-opacity', despues ? 0.9 : 0)
      map.setPaintProperty('riesgo-despues', 'circle-stroke-opacity', despues ? 1 : 0)
      map.setPaintProperty('bajaron', 'circle-stroke-opacity', despues ? 0.95 : 0)
      map.setPaintProperty('barrios-fill', 'fill-color', colorBarrio(despues ? 'nivelD' : 'nivelA'))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [despues])

  // Selección de zona e inmueble
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      map.setFilter('zona-halo', ['==', ['get', 'barrio'], zonaSel ?? ''])
      map.setFilter('barrio-sel', ['==', ['get', 'barrio'], zonaSel ?? ''])
      map.setFilter('inmueble-sel', ['==', ['get', 'id'], inmuebleSel ?? ''])
      const borde: ExpressionSpecification | number = zonaSel ? ['case', ['==', ['get', 'barrio'], zonaSel], 1, 0] : 0
      map.setPaintProperty('riesgo-antes', 'circle-stroke-width', borde)
      map.setPaintProperty('riesgo-despues', 'circle-stroke-width', borde)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonaSel, inmuebleSel])

  // Alertas y reportes
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      map.setFilter('barrios-alerta', ['in', ['get', 'barrio'], ['literal', alerta.map((a) => a.barrio)]])
      const rojas = alerta.filter((a) => a.nivel === 'roja').map((a) => a.barrio)
      map.setPaintProperty('barrios-alerta', 'line-color', ['case', ['in', ['get', 'barrio'], ['literal', rojas]], '#ef4444', '#fb923c'])
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerta])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => (map.getSource('reportes') as GeoJSONSource | undefined)?.setData(aReportes(reportes)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportes])
  useEffect(() => {
    const map = mapRef.current
    if (map) map.getCanvas().style.cursor = modoReporte ? 'crosshair' : ''
  }, [modoReporte])

  // Volar a la zona
  useEffect(() => {
    const map = mapRef.current
    if (!map || !zonaSel) return
    const pts = inmuebles.filter((e) => e.inmueble.barrio === zonaSel)
    if (!pts.length) return
    const b = new LngLatBounds()
    pts.forEach((e) => b.extend([e.inmueble.lon, e.inmueble.lat]))
    map.fitBounds(b, { padding: { top: 80, bottom: 80, left: 80, right: 440 }, maxZoom: 15.5, duration: 900 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonaSel])

  return (
    <>
      <div ref={ref} className="map" />
      {(cargando || error) && (
        <div className="map-estado">
          {error ? (
            <>
              <b>No se pudo cargar el mapa base</b>
              <span>Revisa la conexión a internet. El ranking y el plan siguen funcionando.</span>
            </>
          ) : (
            <>
              <div className="spinner" />
              <span>Cargando mapa de Barranquilla…</span>
            </>
          )}
        </div>
      )}
    </>
  )
}
