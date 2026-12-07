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

interface Props {
  inmuebles: InmuebleEvaluado[]
  zonas: Zona[]
  despues: boolean
  zonaSel: string | null
  inmuebleSel: string | null
  onSelect: (barrio: string, id: string | null) => void
}

const ESTILO = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
const TRANSICION = { duration: 900, delay: 0 }
const RADIO: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 11, 2.2, 14, 5, 17, 10]
const RADIO_HALO: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 11, 4.5, 14, 8, 17, 14]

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

function aGeoJSON(items: InmuebleEvaluado[]): FeatureCollection {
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

export default function MapView({ inmuebles, zonas, despues, zonaSel, inmuebleSel, onSelect }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const listo = useRef(false)
  const pendientes = useRef<(() => void)[]>([])
  const cuandoListo = (fn: () => void) => (listo.current ? fn() : pendientes.current.push(fn))
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(false)

  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const datosRef = useRef({ inmuebles, zonas, despues })
  datosRef.current = { inmuebles, zonas, despues }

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
      map.addLayer({
        id: 'zonas-label',
        type: 'symbol',
        source: 'zonas',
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
        const etiqueta = map.queryRenderedFeatures(ev.point, { layers: ['zonas-label'] })[0]
        const f = masCercano(map, ev, capasClic)
        if (f) onSelectRef.current(String(f.properties.barrio), String(f.properties.id))
        else if (etiqueta) onSelectRef.current(String(etiqueta.properties.barrio), null)
      })
      map.on('mousemove', (ev: MapMouseEvent) => {
        const f = masCercano(map, ev, ['riesgo-antes'])
        const etiqueta = !f && map.queryRenderedFeatures(ev.point, { layers: ['zonas-label'] }).length > 0
        map.getCanvas().style.cursor = f || etiqueta ? 'pointer' : ''
        if (f) {
          tooltip
            .setLngLat((f.geometry as unknown as { coordinates: [number, number] }).coordinates)
            .setHTML(htmlTooltip(f.properties, datosRef.current.despues))
            .addTo(map)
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
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inmuebles, zonas])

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
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [despues])

  // Selección de zona e inmueble
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    cuandoListo(() => {
      map.setFilter('zona-halo', ['==', ['get', 'barrio'], zonaSel ?? ''])
      map.setFilter('inmueble-sel', ['==', ['get', 'id'], inmuebleSel ?? ''])
      const borde: ExpressionSpecification | number = zonaSel ? ['case', ['==', ['get', 'barrio'], zonaSel], 1, 0] : 0
      map.setPaintProperty('riesgo-antes', 'circle-stroke-width', borde)
      map.setPaintProperty('riesgo-despues', 'circle-stroke-width', borde)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonaSel, inmuebleSel])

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
