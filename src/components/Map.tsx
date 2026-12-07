import { useEffect, useRef } from 'react'
import { LngLatBounds, Map as MLMap, NavigationControl, type GeoJSONSource, type MapLayerMouseEvent, type MapMouseEvent } from 'maplibre-gl'
import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec'
import type { FeatureCollection } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import { NIVEL_COLOR } from '../data/schema'
import type { InmuebleEvaluado, Zona } from '../model/prioritize'

interface Props {
  inmuebles: InmuebleEvaluado[]
  zonas: Zona[]
  despues: boolean
  zonaSel: string | null
  onSelect: (barrio: string, id: string | null) => void
}

const ESTILO = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
const colorPorNivel = (prop: string): ExpressionSpecification => [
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

function aGeoJSON(items: InmuebleEvaluado[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: items.map((e) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [e.inmueble.lon, e.inmueble.lat] },
      properties: {
        id: e.inmueble.id,
        barrio: e.inmueble.barrio,
        antes: e.riesgo.nivel,
        despues: e.nivelDespues,
        score: e.riesgo.score,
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
          properties: { barrio: z.barrio, label: `${z.orden}. ${z.barrio}`, orden: z.orden },
        }
      }),
  }
}

export default function MapView({ inmuebles, zonas, despues, zonaSel, onSelect }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const listo = useRef(false)
  const pendientes = useRef<(() => void)[]>([])
  const cuandoListo = (fn: () => void) => (listo.current ? fn() : pendientes.current.push(fn))
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const datosRef = useRef({ inmuebles, zonas })
  datosRef.current = { inmuebles, zonas }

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
    map.on('load', () => {
      map.addSource('inmuebles', { type: 'geojson', data: aGeoJSON(datosRef.current.inmuebles) })
      map.addSource('zonas', { type: 'geojson', data: etiquetas(datosRef.current.zonas, datosRef.current.inmuebles) })
      map.addLayer({
        id: 'inmuebles',
        type: 'circle',
        source: 'inmuebles',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2, 14, 4.5, 17, 9],
          'circle-color': colorPorNivel('antes'),
          'circle-opacity': ['case', ['==', ['get', 'expuesto'], 1], 0.9, 0.35],
          'circle-stroke-width': 0,
          'circle-stroke-color': '#ffffff',
        },
      })
      map.addLayer({
        id: 'zonas-label',
        type: 'symbol',
        source: 'zonas',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 15, 14],
          'text-font': ['Open Sans Bold', 'Noto Sans Bold'],
          'text-offset': [0, -1.6],
          'symbol-sort-key': ['get', 'orden'],
        },
        paint: { 'text-color': '#e2e8f0', 'text-halo-color': '#0b1626', 'text-halo-width': 1.6 },
      })
      map.on('click', (ev: MapMouseEvent) => {
        const { x, y } = ev.point
        const tol = 7
        const fs = map.queryRenderedFeatures([[x - tol, y - tol], [x + tol, y + tol]], { layers: ['inmuebles'] })
        if (!fs.length) return
        // el más cercano al clic
        const cerca = fs
          .map((f) => {
            const c = (f.geometry as unknown as { coordinates: [number, number] }).coordinates
            const p = map.project(c)
            return { f, d: (p.x - x) ** 2 + (p.y - y) ** 2 }
          })
          .sort((a, b) => a.d - b.d)[0].f.properties
        onSelectRef.current(String(cerca.barrio), String(cerca.id))
      })
      map.on('click', 'zonas-label', (ev: MapLayerMouseEvent) => {
        const p = ev.features?.[0]?.properties
        if (p) onSelectRef.current(String(p.barrio), null)
      })
      for (const l of ['inmuebles', 'zonas-label']) {
        map.on('mouseenter', l, () => (map.getCanvas().style.cursor = 'pointer'))
        map.on('mouseleave', l, () => (map.getCanvas().style.cursor = ''))
      }
      listo.current = true
      pendientes.current.splice(0).forEach((fn) => fn())
    })
    return () => {
      listo.current = false
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Datos
  useEffect(() => {
    const map = mapRef.current
    const aplicar = () => {
      ;(map!.getSource('inmuebles') as GeoJSONSource | undefined)?.setData(aGeoJSON(inmuebles))
      ;(map!.getSource('zonas') as GeoJSONSource | undefined)?.setData(etiquetas(zonas, inmuebles))
    }
    if (!map) return
    cuandoListo(aplicar)
  }, [inmuebles, zonas])

  // Antes / después y zona seleccionada
  useEffect(() => {
    const map = mapRef.current
    const aplicar = () => {
      map!.setPaintProperty('inmuebles', 'circle-color', colorPorNivel(despues ? 'despues' : 'antes'))
      map!.setPaintProperty('inmuebles', 'circle-stroke-width', zonaSel ? ['case', ['==', ['get', 'barrio'], zonaSel], 1.2, 0] : 0)
    }
    if (!map) return
    cuandoListo(aplicar)
  }, [despues, zonaSel])

  // Volar a la zona
  useEffect(() => {
    const map = mapRef.current
    if (!map || !zonaSel) return
    const pts = inmuebles.filter((e) => e.inmueble.barrio === zonaSel)
    if (!pts.length) return
    const b = new LngLatBounds()
    pts.forEach((e) => b.extend([e.inmueble.lon, e.inmueble.lat]))
    map.fitBounds(b, { padding: 120, maxZoom: 15.5, duration: 900 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonaSel])

  return <div ref={ref} className="map" />
}
