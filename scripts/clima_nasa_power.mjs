// Descarga la serie climática diaria de Barranquilla desde NASA POWER (API pública, sin clave)
// y la guarda en public/data/clima/barranquilla.json para que la app la cruce con la amenaza.
//
// Uso: node scripts/clima_nasa_power.mjs [AAAAMMDD_inicio] [AAAAMMDD_fin]
// Fuente: NASA Langley Research Center (LaRC) POWER Project, https://power.larc.nasa.gov
import { mkdirSync, writeFileSync } from 'node:fs'

const LAT = 10.96 // centro de Barranquilla
const LON = -74.8
const PARAMS = {
  PRECTOTCORR: 'lluvia', // precipitación corregida, mm/día
  T2M_MAX: 'tmax', // temperatura máxima a 2 m, °C
  RH2M: 'hr', // humedad relativa a 2 m, %
  WS2M: 'viento', // velocidad del viento a 2 m, m/s
}

const hoy = new Date()
const finDefecto = new Date(hoy.getTime() - 10 * 86400000) // POWER publica con unos días de rezago
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '')
const inicio = process.argv[2] ?? '20010101'
const fin = process.argv[3] ?? ymd(finDefecto)

const url =
  'https://power.larc.nasa.gov/api/temporal/daily/point' +
  `?parameters=${Object.keys(PARAMS).join(',')}&community=AG&longitude=${LON}&latitude=${LAT}` +
  `&start=${inicio}&end=${fin}&format=JSON`

console.log(`NASA POWER ${inicio} → ${fin} …`)
const r = await fetch(url)
if (!r.ok) throw new Error(`NASA POWER respondió ${r.status}: ${await r.text()}`)
const json = await r.json()
const p = json.properties.parameter
const relleno = json.header?.fill_value ?? -999

const fechas = Object.keys(p.PRECTOTCORR).sort()
const serie = { fechas }
for (const [param, nombre] of Object.entries(PARAMS)) {
  serie[nombre] = fechas.map((f) => {
    const v = p[param][f]
    return v === relleno || v == null ? null : Math.round(v * 100) / 100
  })
}
// Recorta días finales sin dato (rezago de publicación)
while (serie.fechas.length && serie.lluvia.at(-1) === null) {
  for (const k of Object.keys(serie)) serie[k].pop()
}

const salida = {
  fuente: 'NASA LaRC POWER Project (power.larc.nasa.gov), datos diarios, comunidad AG',
  descargado: new Date().toISOString().slice(0, 10),
  lat: LAT,
  lon: LON,
  unidades: { lluvia: 'mm/día', tmax: '°C', hr: '%', viento: 'm/s' },
  ...serie,
}
mkdirSync('public/data/clima', { recursive: true })
writeFileSync('public/data/clima/barranquilla.json', JSON.stringify(salida))
console.log(`Guardados ${serie.fechas.length} días (${serie.fechas[0]} → ${serie.fechas.at(-1)}) en public/data/clima/barranquilla.json`)
