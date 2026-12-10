import { AMENAZA_LABEL, MEDIDA_LABEL, NIVEL_COLOR, NIVEL_LABEL, type Amenaza } from '../data/schema'
import { recomendarAgendamiento, URGENCIA_LABEL } from '../model/agendamiento'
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

const f1 = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const f2 = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Ficha técnica del inmueble para el funcionario: el detalle completo del puntaje, lista para imprimir o guardar como PDF. */
export function imprimirFichaTecnica(e: InmuebleEvaluado, z: Zona, pesoFisica: number, posicion?: number) {
  const i = e.inmueble
  const r = e.riesgo
  const rec = recomendarAgendamiento(e)
  const etq = (k: string) => esc(ETIQUETA_VARIABLE[k] ?? k)
  const tabla = (titulo: string, d: Record<string, number>) =>
    `<table><thead><tr><th>${titulo}</th><th>Aporte</th></tr></thead><tbody>${Object.entries(d)
      .map(([k, v]) => `<tr><td>${etq(k)}</td><td class="num">${f2(v)}</td></tr>`)
      .join('')}</tbody></table>`
  const amenaza = r.detalle.amenaza
    ? Object.entries(r.detalle.amenaza)
        .map(([k, v], j) => `${j ? (v >= 0 ? '+ ' : '− ') : ''}${etq(k)} ${f2(Math.abs(v))}`)
        .join(' ')
    : ''
  const reto = i.reto
  const datos = reto
    ? [
        `${esc(i.barrio)} · ${esc(i.localidad)}`,
        `Material: ${esc(reto.material ?? 'sin dato')} · estado ${esc(reto.estado ?? 'sin dato')}`,
        `${reto.eventos_previos} eventos previos${reto.ultima_visita ? ` · última visita ${esc(reto.ultima_visita)}` : ' · nunca visitado'}`,
        `${reto.menores_5} menores de 5 · ${reto.adultos_mayores} adultos mayores · ${reto.discapacidad} con discapacidad`,
      ]
    : [`${esc(i.barrio)} · ${esc(i.localidad)}`]
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Ficha técnica ${esc(i.id)}</title>
<style>@page{size:Letter;margin:14mm}body{font-family:system-ui,'Segoe UI',sans-serif;max-width:760px;margin:0 auto;color:#0b1f4d;line-height:1.4;font-size:13px}
h1{font-size:20px;margin:2px 0 4px}h2{font-size:14px;margin:14px 0 6px;color:#0d9488}
.nivel{display:inline-block;padding:3px 10px;border-radius:6px;color:#111;font-weight:800;background:${NIVEL_COLOR[r.nivel]}}
.formula{font-family:Consolas,monospace;background:#f2f5fa;padding:8px 10px;border-radius:6px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}table{width:100%;border-collapse:collapse}th{text-align:left;border-bottom:2px solid #0b1f4d;padding:3px 4px}
td{border-bottom:1px solid #dce3ee;padding:3px 4px}.num{text-align:right;font-variant-numeric:tabular-nums}small{color:#55657f}ul{margin:4px 0;padding-left:18px}</style></head><body>
<small>Previene Quilla · Ficha técnica del inmueble · uso interno del funcionario</small>
<h1>${esc(i.id)}${posicion ? ` · posición ${posicion}` : ''} <span class="nivel">${f1(r.score)} · ${NIVEL_LABEL[r.nivel]}</span></h1>
<p>Zona <b>${esc(z.barrio)}</b> · Amenaza: <b>${esc(AMENAZA_LABEL[i.amenaza_tipo])}</b> · ${i.personas} personas en ${i.hogares} hogares · estrato ${i.estrato} · ${i.pisos} piso(s)${i.informal ? ' · informal' : ''}</p>
<h2>Puntaje</h2>
<div class="formula">${f1(r.score)} = 100 × A ${f2(r.A)} × (${f2(pesoFisica)}·Vf ${f2(r.Vf)} + ${f2(1 - pesoFisica)}·Vs ${f2(r.Vs)})</div>
${amenaza ? `<p>Amenaza ${f2(r.Abase)} = ${amenaza}</p>` : ''}
${r.multClima !== 1 ? `<p>Amenaza ${f2(r.Abase)} (estructural) × ${f2(r.multClima)} (clima) = ${f2(r.A)}</p>` : ''}
<h2>Vulnerabilidad</h2>
<div class="cols">${tabla('Física', r.detalle.fisica)}${tabla('Social', r.detalle.social)}</div>
<p>Factor dominante: <b>vulnerabilidad ${r.dominante === 'fisica' ? 'física' : 'social'}</b>.</p>
<h2>Datos del inmueble</h2><ul>${datos.map((d) => `<li>${d}</li>`).join('')}</ul>
${reto?.imputado.length ? `<p><b>Sin dato de ${esc(reto.imputado.join(' y '))}:</b> se usó un valor conservador y se programa visita técnica.</p>` : ''}
<h2>Medida y contacto</h2>
<p>Medida: <b>${MEDIDA_LABEL[e.medida]}</b>${e.enPlan ? ` → riesgo ${f1(r.score)} → <b>${f1(e.scoreDespues)}</b> (${NIVEL_LABEL[e.nivelDespues]})` : ' (fuera del presupuesto actual o solo monitoreo)'}. ${esc(z.razon)}</p>
<p>Contacto óptimo: <b>${esc(rec.canalOptimo)}</b>${rec.canalRespaldo ? ` · respaldo ${esc(rec.canalRespaldo)}` : ''} · ${esc(URGENCIA_LABEL[rec.urgencia])}. ${esc(rec.razon)}</p>
<small>Datos del sample sintético del reto. La ficha no incluye nombres ni teléfonos. Para guardarla en PDF, elija «Guardar como PDF» en la ventana de impresión.</small>
<script>window.onload=()=>window.print()</script></body></html>`
  const w = window.open('', '_blank')
  if (!w) return
  w.document.write(html)
  w.document.close()
}
