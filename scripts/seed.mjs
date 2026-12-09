// Genera datos SEMILLA (sintéticos) para desarrollar mientras llegan los datos reales.
// Los barrios y su perfil de amenaza siguen la geografía documentada de Barranquilla
// (ladera suroccidental, arroyos del sur, ribera del Magdalena, lotes con vegetación),
// pero las coordenadas son aproximadas y los atributos de cada inmueble son simulados.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'

let s = 20261209
const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296)
const between = (a, b) => a + rnd() * (b - a)
const pickW = (opts) => {
  const tot = opts.reduce((a, o) => a + o[1], 0)
  let r = rnd() * tot
  for (const [v, w] of opts) if ((r -= w) <= 0) return v
  return opts[0][0]
}
const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5

// Coordenadas reales de los barrios (centroide del polígono oficial del POT).
// Si existe public/data/real/barrios.geojson, se usan; si no, quedan las aproximadas.
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const REAL = new Map()
if (existsSync('public/data/real/barrios.geojson')) {
  const real = JSON.parse(readFileSync('public/data/real/barrios.geojson', 'utf8'))
  for (const f of real.features) {
    const g = f.geometry
    if (!g || !f.properties?.barrio) continue
    const rings = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []
    let sx = 0, sy = 0, n = 0
    for (const ring of rings) for (const [x, y] of ring) { sx += x; sy += y; n++ }
    if (n) REAL.set(norm(f.properties.barrio), [+(sy / n).toFixed(6), +(sx / n).toFixed(6)]) // [lat, lon]
  }
}

// [barrio, localidad, lat, lon, n, estrato, informal%, perfil amenaza [[tipo, peso]], rango nivel]
const B = [
  // Ladera suroccidental: deslizamiento
  ['Nueva Colombia', 'Suroccidente', 10.9505, -74.83, 120, 1, 0.55, [['deslizamiento', 8], ['inundacion', 1], ['ninguna', 1]], [0.65, 1]],
  ['Las Malvinas', 'Suroccidente', 10.933, -74.825, 110, 1, 0.5, [['deslizamiento', 6], ['incendio', 2], ['ninguna', 2]], [0.55, 0.95]],
  ['Villa San Pedro II', 'Suroccidente', 10.942, -74.835, 90, 1, 0.6, [['deslizamiento', 7], ['ninguna', 3]], [0.6, 0.98]],
  ['El Bosque', 'Suroccidente', 10.944, -74.819, 130, 2, 0.3, [['deslizamiento', 4], ['inundacion', 4], ['ninguna', 2]], [0.45, 0.9]],
  ['Lipaya', 'Suroccidente', 10.929, -74.833, 70, 1, 0.65, [['deslizamiento', 4], ['incendio', 4], ['ninguna', 2]], [0.5, 0.9]],
  ['Campo Alegre', 'Metropolitana', 10.962, -74.832, 100, 2, 0.35, [['deslizamiento', 7], ['ninguna', 3]], [0.6, 0.97]],
  ['Loma Roja', 'Metropolitana', 10.959, -74.838, 80, 1, 0.55, [['deslizamiento', 7], ['ninguna', 3]], [0.6, 0.95]],
  ['Villa del Rosario', 'Metropolitana', 10.965, -74.84, 80, 2, 0.4, [['deslizamiento', 6], ['ninguna', 4]], [0.5, 0.9]],
  // Arroyos del sur: inundación
  ['Carrizal', 'Suroccidente', 10.956, -74.818, 110, 2, 0.2, [['inundacion', 7], ['ninguna', 3]], [0.5, 0.95]],
  ['La Pradera', 'Suroccidente', 10.938, -74.812, 100, 2, 0.15, [['inundacion', 6], ['ninguna', 4]], [0.45, 0.85]],
  ['Me Quejo', 'Suroccidente', 10.948, -74.81, 100, 1, 0.3, [['inundacion', 7], ['ninguna', 3]], [0.5, 0.9]],
  ['Siete de Abril', 'Suroccidente', 10.954, -74.81, 90, 2, 0.1, [['inundacion', 5], ['ninguna', 5]], [0.35, 0.75]],
  ['Las Américas', 'Suroccidente', 10.933, -74.808, 90, 2, 0.15, [['inundacion', 5], ['ninguna', 5]], [0.35, 0.8]],
  ['Santo Domingo', 'Metropolitana', 10.93, -74.799, 90, 2, 0.2, [['inundacion', 5], ['ninguna', 5]], [0.35, 0.75]],
  ['Carlos Meisel', 'Metropolitana', 10.94, -74.795, 90, 2, 0.1, [['inundacion', 4], ['ninguna', 6]], [0.3, 0.7]],
  // Suroriente y ribera del Magdalena
  ['Rebolo', 'Suroriente', 10.962, -74.773, 130, 1, 0.35, [['inundacion', 8], ['ninguna', 2]], [0.55, 0.98]],
  ['La Luz', 'Suroriente', 10.956, -74.77, 110, 1, 0.3, [['inundacion', 7], ['ninguna', 3]], [0.5, 0.95]],
  ['Las Nieves', 'Suroriente', 10.95, -74.775, 110, 2, 0.2, [['inundacion', 6], ['ninguna', 4]], [0.45, 0.9]],
  ['La Chinita', 'Suroriente', 10.953, -74.765, 100, 1, 0.55, [['inundacion', 8], ['ninguna', 2]], [0.7, 1]],
  ['Barlovento', 'Norte - Centro Histórico', 10.978, -74.765, 80, 1, 0.6, [['inundacion', 8], ['ninguna', 2]], [0.75, 1]],
  ['San Roque', 'Suroriente', 10.966, -74.778, 80, 2, 0.1, [['inundacion', 4], ['ninguna', 6]], [0.3, 0.7]],
  ['Simón Bolívar', 'Suroriente', 10.945, -74.78, 90, 2, 0.15, [['inundacion', 5], ['ninguna', 5]], [0.35, 0.8]],
  // Norte / Riomar
  ['Barrio Abajo', 'Norte - Centro Histórico', 10.985, -74.78, 90, 3, 0.05, [['inundacion', 4], ['ninguna', 6]], [0.3, 0.7]],
  ['El Prado', 'Norte - Centro Histórico', 10.993, -74.795, 60, 5, 0, [['inundacion', 1], ['ninguna', 9]], [0.2, 0.5]],
  ['Villa Santos', 'Riomar', 11.012, -74.835, 70, 6, 0, [['inundacion', 3], ['ninguna', 7]], [0.4, 0.8]],
  ['Las Flores', 'Riomar', 11.04, -74.825, 100, 1, 0.5, [['inundacion', 7], ['ninguna', 3]], [0.55, 0.95]],
  ['La Playa', 'Riomar', 11.025, -74.855, 80, 2, 0.35, [['incendio', 5], ['inundacion', 2], ['ninguna', 3]], [0.45, 0.85]],
  ['Altos de Riomar', 'Riomar', 11.015, -74.845, 60, 5, 0, [['incendio', 4], ['ninguna', 6]], [0.35, 0.7]],
  // Sur: lotes con vegetación
  ['Los Olivos', 'Suroccidente', 10.925, -74.82, 90, 1, 0.4, [['incendio', 6], ['ninguna', 4]], [0.45, 0.9]],
  ['Ciudad Modesto', 'Metropolitana', 10.923, -74.803, 80, 2, 0.2, [['incendio', 5], ['ninguna', 5]], [0.35, 0.8]],
]

const features = []
let id = 0
let realCoords = 0
for (const [barrio, localidad, lat0, lon0, n, estrato, informalP, perfil, [lo, hi]] of B) {
  const rc = REAL.get(norm(barrio))
  const lat = rc ? rc[0] : lat0
  const lon = rc ? rc[1] : lon0
  if (rc) realCoords++
  for (let k = 0; k < n; k++) {
    const r = Math.sqrt(rnd()) * 0.0035
    const t = rnd() * 2 * Math.PI
    const tipo = pickW(perfil)
    const informal = rnd() < informalP
    const est = Math.max(1, Math.min(6, estrato + (rnd() < 0.2 ? 1 : 0)))
    const hogares = pickW([[1, 6], [2, 3], [3, 1]])
    const personas = Math.max(1, Math.round(hogares * between(2.5, 4.8)))
    const pobreza = Math.max(0, Math.min(1, (6 - est) / 6 + (informal ? 0.15 : 0) + gauss() * 0.15))
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [+(lon + r * Math.cos(t)).toFixed(6), +(lat + r * Math.sin(t)).toFixed(6)] },
      properties: {
        id: `BQ-${String(++id).padStart(5, '0')}`,
        barrio,
        localidad,
        amenaza_tipo: tipo,
        amenaza_nivel: tipo === 'ninguna' ? 0 : +Math.min(1, Math.max(0, between(lo, hi) + gauss() * 0.05)).toFixed(3),
        material: +Math.min(1, Math.max(0, (informal ? 0.75 : 0.35) + (3 - est) * 0.08 + gauss() * 0.2)).toFixed(3),
        pisos: est >= 5 ? pickW([[2, 3], [3, 4], [5, 3]]) : pickW([[1, 6], [2, 3], [3, 1]]),
        informal,
        estrato: est,
        hogares,
        personas,
        ipm: +pobreza.toFixed(3),
        dependientes: +Math.min(1, Math.max(0, 0.35 + gauss() * 0.15)).toFixed(3),
      },
    })
  }
}

mkdirSync('public/data/seed', { recursive: true })
writeFileSync('public/data/seed/inmuebles.geojson', JSON.stringify({ type: 'FeatureCollection', features }))
console.log(`Semilla: ${features.length} inmuebles en ${B.length} barrios (${realCoords} con coordenadas reales del POT)`)
