import { AMENAZA_LABEL, MEDIDA_LABEL, NIVEL_COLOR, NIVEL_LABEL, type Amenaza } from '../data/schema'
import type { InmuebleEvaluado, Zona } from '../model/prioritize'
import { principalesFactores } from '../model/prioritize'
import { ETIQUETA_VARIABLE } from './etiquetas'

const QUE_HACER: Record<Exclude<Amenaza, 'ninguna'>, string[]> = {
  inundacion: [
    'Si llueve fuerte, aléjese del cauce y no cruce calles con corriente.',
    'Suba documentos, medicamentos y aparatos eléctricos a una parte alta.',
    'Tenga lista una maleta de emergencia (agua, linterna, radio, documentos).',
    'Acuerde con su familia un punto de encuentro seguro fuera de la zona.',
  ],
  deslizamiento: [
    'Revise grietas nuevas en paredes y pisos, puertas que se traban o árboles inclinados.',
    'No haga cortes ni rellenos en la ladera y no bote aguas al terreno.',
    'Si escucha ruidos de tierra o ve agua turbia brotar, salga de inmediato.',
    'Tenga lista una maleta de emergencia y un punto de encuentro seguro.',
  ],
  incendio: [
    'Mantenga limpio de maleza y basura el frente y el patio de la vivienda.',
    'No queme basura ni haga fogatas en temporada seca.',
    'Tenga a mano agua y una manguera; conozca la ruta de salida.',
    'Si ve humo o fuego en la vegetación, llame a la línea 123.',
  ],
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Ficha imprimible para la familia: su nivel de riesgo, por qué y qué hacer. Sin nombres ni teléfonos. */
export function imprimirFicha(e: InmuebleEvaluado, z: Zona, pesoFisica: number) {
  const i = e.inmueble
  const tipo = i.amenaza_tipo === 'ninguna' ? 'inundacion' : i.amenaza_tipo
  const nivel = e.riesgo.nivel
  const por = principalesFactores(e, pesoFisica, 3).map((k) => ETIQUETA_VARIABLE[k] ?? k)
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Ficha ${esc(i.id)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:24px auto;color:#111;line-height:1.45}h1{font-size:22px;margin:0}
.nivel{display:inline-block;padding:6px 14px;border-radius:8px;color:#111;font-weight:800;font-size:20px;background:${NIVEL_COLOR[nivel]}}
.caja{border:2px solid #111;border-radius:10px;padding:12px 16px;margin:14px 0}li{margin:4px 0}small{color:#555}</style></head><body>
<small>Ficha para la familia · Plan de prevención por zona</small>
<h1>Inmueble ${esc(i.id)} · ${esc(i.barrio)}</h1>
<p>${esc(i.localidad)} · Zona ${esc(z.barrio)} · Amenaza: <b>${esc(AMENAZA_LABEL[i.amenaza_tipo])}</b></p>
<p>Nivel de riesgo: <span class="nivel">${NIVEL_LABEL[nivel]} · ${Math.round(e.riesgo.score)}/100</span></p>
<div class="caja"><b>¿Por qué?</b><br>Lo que más sube su riesgo: ${esc(por.join(', ') || 'la amenaza del sitio')}.</div>
<div class="caja"><b>¿Qué va a hacer la entidad?</b><br>Medida para su vivienda: <b>${MEDIDA_LABEL[e.medida]}</b>. ${esc(z.razon)}</div>
<div class="caja"><b>¿Qué hacer en su casa?</b><ul>${QUE_HACER[tipo].map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
<p><b>Emergencias: línea 123.</b></p>
<small>Datos del sample sintético del reto. Esta ficha no incluye datos personales.</small>
<script>window.onload=()=>window.print()</script></body></html>`
  const w = window.open('', '_blank')
  if (!w) return
  w.document.write(html)
  w.document.close()
}
