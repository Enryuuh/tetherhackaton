/**
 * Lectura por voz (texto → voz) para personas con discapacidad visual o baja lectura.
 *
 * Usa la Web Speech API del navegador (`speechSynthesis`), con voz en español
 * (prioridad es-CO → es-419 → es-ES → es). No necesita servidor, claves ni dependencias:
 * funciona igual en Vercel (`/consulta`), en local y —si QVAC está encendido— junto a la IA local.
 *
 * Los modelos de voz locales de QVAC (Parakeet ASR / Supertonic TTS en `.qvac/models`) son
 * del runtime de escritorio de QVAC y no pueden cargarse desde una página web; por eso la
 * lectura en el navegador va con `speechSynthesis`, disponible en Chrome/Edge/Safari.
 */

export type EstadoLectura = 'reposo' | 'leyendo' | 'pausado'

export interface VozLike {
  lang: string
  name?: string
  default?: boolean
}

/** Elige la mejor voz en español disponible: es-CO, luego es-419, es-ES y cualquier es. */
export function elegirVoz<T extends VozLike>(voces: readonly T[]): T | undefined {
  if (!voces.length) return undefined
  const lang = (v: VozLike) => (v.lang ?? '').toLowerCase().replace('_', '-')
  const busca = (prefijo: string) => voces.find((v) => lang(v) === prefijo || lang(v).startsWith(prefijo + '-'))
  return (
    busca('es-co') ??
    busca('es-419') ??
    busca('es-es') ??
    busca('es') ??
    voces.find((v) => v.default) ??
    voces[0]
  )
}

/** Deja el texto listo para oírlo: símbolos usuales de la UI se dicen en palabras. */
export function normalizarTextoParaLectura(texto: string): string {
  return texto
    .replace(/%/g, ' por ciento ')
    .replace(/×/g, ' por ')
    .replace(/\$/g, 'pesos ')
    .replace(/[→›»]/g, ', ')
    .replace(/[•·]/g, ', ')
    .replace(/[[\]{}<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
}

const UNIDADES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve']
const VEINTES = ['veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve']
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos']

function bajoMil(n: number): string {
  if (n === 0) return 'cero'
  if (n === 100) return 'cien'
  const partes: string[] = []
  const c = Math.floor(n / 100)
  const resto = n % 100
  if (c) partes.push(CENTENAS[c])
  if (resto >= 20 && resto < 30) partes.push(VEINTES[resto - 20])
  else if (resto >= 10 && resto < 20) partes.push(UNIDADES[resto])
  else if (resto > 0) {
    const d = Math.floor(resto / 10)
    const u = resto % 10
    if (d >= 3) partes.push(u ? `${DECENAS[d]} y ${UNIDADES[u]}` : DECENAS[d])
    else if (u) partes.push(UNIDADES[u])
  }
  return partes.join(' ')
}

/** Número entero en palabras en español (0 a 999.999.999), para que el locutor no lea cifras crudas. */
export function numeroEnPalabras(n: number): string {
  if (!Number.isFinite(n)) return ''
  if (n < 0) return `menos ${numeroEnPalabras(-n)}`
  if (n < 1000) return bajoMil(n)
  const millones = Math.floor(n / 1_000_000)
  const miles = Math.floor((n % 1_000_000) / 1000)
  const resto = n % 1000
  const partes: string[] = []
  if (millones) partes.push(millones === 1 ? 'un millón' : `${bajoMil(millones)} millones`)
  if (miles) partes.push(miles === 1 ? 'mil' : `${bajoMil(miles)} mil`)
  if (resto) partes.push(bajoMil(resto))
  return partes.join(' ').trim() || 'cero'
}

const ABREVIATURAS: Array<[RegExp, string]> = [
  [/\bEj\./gi, 'Por ejemplo,'],
  [/\betc\./gi, 'etcétera,'],
  [/\bkm\b/gi, 'kilómetros'],
  [/\bmm\b/gi, 'milímetros'],
  [/\bcop\b/gi, 'pesos colombianos'],
  [/\bsr\./gi, 'señor'],
  [/\bsra\./gi, 'señora'],
  [/\bdra\./gi, 'doctora'],
]

/** Siglas que el locutor sí deletrea/lee como sigla; el resto de MAYÚSCULAS (titulares) baja a minúscula. */
const ACRONIMOS = new Set(['DANE', 'POT', 'NASA', 'QVAC', 'FIRMS', 'IDEAM', 'GPS'])

function numeroCrudoEnPalabras(crudo: string): string {
  const sinMiles = crudo.replace(/\.(?=\d{3}(?:,|$))/g, '')
  const [entero, decimales] = sinMiles.split(',')
  const palabras = numeroEnPalabras(Number(entero)) || entero
  if (!decimales) return palabras
  return `${palabras} coma ${[...decimales].map((d) => UNIDADES[Number(d)] ?? d).join(' ')}`
}

/**
 * Reescribe el texto como lo diría una persona locutora: sin barras ni símbolos de pantalla,
 * sin direcciones web, con abreviaturas explicadas y cada número dicho en palabras
 * («123» → «ciento veintitrés», «60,3» → «sesenta coma tres»).
 */
export function humanizarParaLocutor(texto: string): string {
  let t = normalizarTextoParaLectura(texto)
  t = t
    .replace(/https?:\/\/\S+|www\.\S+/gi, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/&/g, ' y ')
    .replace(/@/g, ' arroba ')
    .replace(/[/\\]/g, ' ')
    .replace(/[|]/g, ', ')
    .replace(/[—–]/g, ', ')
    .replace(/[:;]/g, ', ')
    .replace(/[()]/g, ' ')
  for (const [re, reemplazo] of ABREVIATURAS) t = t.replace(re, reemplazo)
  // Titulares en MAYÚSCULAS (por diseño): las voces tienden a deletrearlas; se leen en caso normal,
  // conservando las tildes («ESTÁ» → «está») y las siglas conocidas.
  t = t.replace(/(?<![A-ZÁÉÍÓÚÜÑ])[A-ZÁÉÍÓÚÜÑ]{2,}(?![A-ZÁÉÍÓÚÜÑ])/g, (w) => (ACRONIMOS.has(w) ? w : w.toLowerCase()))
  t = t.replace(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d+|\d+/g, numeroCrudoEnPalabras)
  return t
    .replace(/,\s*,/g, ', ')
    .replace(/,\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim()
}

/** Presentación hablada según la pantalla: el guía se presenta antes de leer el contenido. */
export function presentacionLocutor(ruta: string): string {
  if (/consulta|publica/.test(ruta))
    return 'Bienvenido a Previene Quilla, la consulta ciudadana para cuidar a tu familia en Barranquilla. Te voy a leer la información de forma clara y sin afán. Si quieres, activa la guía del cursor y te explico cada botón a medida que pases sobre él. Comenzamos.'
  if (/campo/.test(ruta))
    return 'Estás en la agenda del funcionario de campo. Te leo el contenido de la pantalla de forma clara. Puedes activar la guía del cursor para escuchar qué hace cada elemento.'
  return 'Estás en Previene Quilla, la herramienta de planeación del riesgo de Barranquilla. Te leo el contenido de la pantalla de forma clara. Puedes activar la guía del cursor para escuchar qué hace cada elemento a medida que pases sobre él. Comenzamos.'
}

export interface ObjetivoGuia {
  rol: 'boton' | 'enlace' | 'caja' | 'lista' | 'interruptor' | 'tarjeta' | 'otro'
  texto: string
  /** Explicación curada (data-guia / title): si existe, se dice tal cual, en tono humano. */
  ayuda?: string
}

const AYUDA_POR_ACCION: Array<[RegExp, string]> = [
  [/escuchar|lectura|leer todo/i, 'Si lo pulsas, te leo este contenido en voz alta, como un locutor.'],
  [/detener|parar/i, 'Si lo pulsas, la lectura se detiene.'],
  [/ejecutar plan/i, 'Si lo pulsas, la app aplica el plan con el presupuesto elegido y muestra cuántas viviendas dejan de estar en riesgo crítico.'],
  [/cerrar/i, 'Si lo pulsas, se cierra este panel.'],
  [/centrar/i, 'Si lo pulsas, el mapa vuelve a mostrar toda Barranquilla.'],
  [/desplegar mapa|ocultar mapa/i, 'Si lo pulsas, se muestra u oculta el mapa de zonas de riesgo.'],
  [/oscuro|claro/i, 'Si lo pulsas, cambia el fondo entre claro y oscuro.'],
]

/** Convierte un control de la pantalla en una explicación hablada breve y humana. */
export function explicacionParaGuia(objetivo: ObjetivoGuia): string {
  const ayuda = objetivo.ayuda?.trim()
  if (ayuda) return humanizarParaLocutor(ayuda)
  const textoCrudo = humanizarParaLocutor(objetivo.texto).replace(/\.+$/, '')
  if (!textoCrudo) return ''
  const texto = textoCrudo.charAt(0).toUpperCase() + textoCrudo.slice(1)
  const accion = AYUDA_POR_ACCION.find(([re]) => re.test(textoCrudo))?.[1]
  switch (objetivo.rol) {
    case 'boton':
      return `Botón. ${texto}. ${accion ?? 'Pulsa para activarlo.'}`
    case 'enlace':
      return `Enlace. ${texto}. ${accion ?? 'Pulsa para ir ahí.'}`
    case 'caja':
      return `Caja de texto. ${texto}. Escribe aquí lo que necesitas.`
    case 'lista':
      return `Lista desplegable. ${texto}. Elige una opción de la lista.`
    case 'interruptor':
      return `Interruptor. ${texto}. ${accion ?? 'Pulsa para activarlo o desactivarlo.'}`
    case 'tarjeta':
      return `${texto}. ${accion ?? 'Pulsa para ver el detalle.'}`
    default:
      return texto
  }
}

/**
 * Trocea el texto en frases cortas para la cola de voz.
 * Chrome corta las locuciones largas (~15 s): encadenar frases de ≤ max caracteres lo evita.
 */
export function trocearParaVoz(texto: string, max = 180): string[] {
  const limpio = humanizarParaLocutor(texto)
  if (!limpio) return []
  const frases = limpio.match(/[^.!?:;]+[.!?:;]?/g) ?? [limpio]
  const trozos: string[] = []
  let actual = ''
  const empujar = (t: string) => {
    const tLimpio = t.trim()
    if (tLimpio) trozos.push(tLimpio)
  }
  for (const frase of frases) {
    const f = frase.trim()
    if (!f) continue
    if (f.length > max) {
      if (actual) empujar(actual)
      actual = ''
      for (let i = 0; i < f.length; i += max) empujar(f.slice(i, i + max))
      continue
    }
    if (actual && actual.length + 1 + f.length > max) {
      empujar(actual)
      actual = f
    } else {
      actual = actual ? `${actual} ${f}` : f
    }
  }
  if (actual) empujar(actual)
  return trozos
}

/** Tipo de segmento según la estructura del documento (como en Markdown: #, ##, párrafo, lista). */
export type TipoSegmentoVoz = 'titulo' | 'subtitulo' | 'parrafo' | 'item' | 'nota'

export interface SegmentoVoz {
  tipo: TipoSegmentoVoz
  texto: string
  /** Posición en una lista ordenada (1 = primero): se dice el ordinal al locutar. */
  orden?: number
}

const ORDINALES = ['primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno', 'décimo']

export function ordinalEnPalabras(n: number): string {
  return ORDINALES[n - 1] ?? numeroEnPalabras(n)
}

/** Trocea segmentos conservando su tipo (para la prosodia) y cerrando cada frase con pausa. */
export function trocearSegmentos(segmentos: readonly SegmentoVoz[], max = 180): SegmentoVoz[] {
  const salida: SegmentoVoz[] = []
  for (const seg of segmentos) {
    const ordinal = ordinalEnPalabras(seg.orden ?? 0)
    const prefijo = seg.tipo === 'item' && seg.orden ? `${ordinal.charAt(0).toUpperCase()}${ordinal.slice(1)}, ` : ''
    for (const trozo of trocearParaVoz(prefijo + seg.texto, max)) {
      salida.push({ tipo: seg.tipo, texto: /[.!?]$/.test(trozo) ? trozo : `${trozo}.` })
    }
  }
  return salida
}

const EXCLUIR_LECTURA = 'script, style, button, nav, input, select, textarea, svg, [aria-hidden="true"], [data-no-lectura]'

/**
 * Extrae la página visible como segmentos con estructura (título, subtítulo, párrafo, ítem),
 * igual que un Markdown: h1/h2 → título, h3-h6 → subtítulo, p → párrafo, li de ol → ítem numerado.
 * Excluye botones, navegación y formularios, que la voz no necesita leer.
 */
export function extraerSegmentosVisible(): SegmentoVoz[] {
  if (typeof document === 'undefined') return []
  const raiz = document.querySelector('main') ?? document.body
  if (!raiz) return []
  const clon = raiz.cloneNode(true) as HTMLElement
  clon.querySelectorAll(EXCLUIR_LECTURA).forEach((n) => n.remove())
  const salida: SegmentoVoz[] = []
  const empujar = (tipo: TipoSegmentoVoz, crudo: string, orden?: number) => {
    const texto = humanizarParaLocutor(crudo)
    if (texto) salida.push(orden ? { tipo, texto, orden } : { tipo, texto })
  }
  const recorrer = (el: Element) => {
    el.childNodes.forEach((nodo) => {
      if (nodo.nodeType === Node.TEXT_NODE) {
        if (nodo.textContent?.trim()) empujar('parrafo', nodo.textContent)
        return
      }
      if (nodo.nodeType !== Node.ELEMENT_NODE) return
      const hijo = nodo as HTMLElement
      const tag = hijo.tagName
      const texto = () => hijo.innerText || hijo.textContent || ''
      if (tag === 'H1' || tag === 'H2') empujar('titulo', texto())
      else if (tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6' || tag === 'SUMMARY') empujar('subtitulo', texto())
      else if (tag === 'P' || tag === 'BLOCKQUOTE') empujar('parrafo', texto())
      else if (tag === 'LI') {
        const padre = hijo.parentElement
        const orden =
          padre?.tagName === 'OL'
            ? [...padre.children].filter((h) => h.tagName === 'LI').indexOf(hijo) + 1
            : undefined
        empujar('item', texto(), orden)
      } else if (tag === 'TD' || tag === 'TH') empujar('nota', texto())
      else recorrer(hijo)
    })
  }
  recorrer(clon)
  return salida
}

/**
 * Extrae el texto visible principal de la página (para «Escuchar todo»):
 * excluye botones, navegación, formularios y controles, que la voz no necesita leer.
 */
export function extraerTextoVisible(): string {
  return extraerSegmentosVisible()
    .map((s) => (s.tipo === 'item' && s.orden ? `${ordinalEnPalabras(s.orden)}, ${s.texto}` : s.texto))
    .join(' ')
}

/** ¿El navegador soporta lectura por voz? */
export function vozSoportada(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

/* -------------------------------------------------- controlador único de lectura */

interface Oyente {
  (): void
}

let estado: EstadoLectura = 'reposo'
let velocidad = 1
let oyentes = new Set<Oyente>()
let temporizadorRescue: ReturnType<typeof setInterval> | undefined

function avisar() {
  oyentes.forEach((o) => o())
}

function terminar() {
  estado = 'reposo'
  if (temporizadorRescue) clearInterval(temporizadorRescue)
  temporizadorRescue = undefined
  avisar()
}

/** Prosodia de locutor según el tipo de segmento: el título baja y se detiene, la pregunta sube al final. */
const PROSODIA: Record<TipoSegmentoVoz, { pitch: number; factorRate: number }> = {
  titulo: { pitch: 0.88, factorRate: 0.92 },
  subtitulo: { pitch: 0.93, factorRate: 0.96 },
  parrafo: { pitch: 0.98, factorRate: 1 },
  item: { pitch: 1.0, factorRate: 0.98 },
  nota: { pitch: 1.02, factorRate: 1.05 },
}

/** Lee segmentos en voz alta con la entonación de su tipo. Devuelve false si no se puede. */
function leerSegmentos(segmentos: readonly SegmentoVoz[], vel = velocidad): boolean {
  if (!vozSoportada()) return false
  const trozos = trocearSegmentos(segmentos)
  if (!trozos.length) return false
  velocidad = vel
  window.speechSynthesis.cancel()
  const sintesis = window.speechSynthesis
  const voz = elegirVoz(sintesis.getVoices())
  let pendientes = trozos.length
  for (const trozo of trozos) {
    const u = new SpeechSynthesisUtterance(trozo.texto)
    u.lang = voz?.lang ?? 'es-CO'
    if (voz) u.voice = voz
    const prosodia = PROSODIA[trozo.tipo]
    u.rate = velocidad * prosodia.factorRate
    u.pitch = /\?\s*$/.test(trozo.texto) ? Math.min(1.15, prosodia.pitch + 0.08) : prosodia.pitch
    u.onend = u.onerror = () => {
      if (--pendientes <= 0) terminar()
    }
    sintesis.speak(u)
  }
  estado = 'leyendo'
  // Chrome pausa locuciones largas en segundo plano: un «resume» periódico lo evita.
  if (temporizadorRescue) clearInterval(temporizadorRescue)
  temporizadorRescue = setInterval(() => {
    if (estado === 'leyendo' && sintesis.speaking && !sintesis.paused) sintesis.resume()
  }, 8000)
  avisar()
  return true
}

/** Lee un texto plano en voz alta (en español si hay voz en español). Devuelve false si no se puede. */
function leer(texto: string, vel = velocidad): boolean {
  return leerSegmentos([{ tipo: 'parrafo', texto }], vel)
}

function detener() {
  if (!vozSoportada()) return terminar()
  window.speechSynthesis.cancel()
  terminar()
}

function alternarPausa() {
  if (!vozSoportada()) return
  if (estado === 'leyendo') {
    window.speechSynthesis.pause()
    estado = 'pausado'
  } else if (estado === 'pausado') {
    window.speechSynthesis.resume()
    estado = 'leyendo'
  }
  avisar()
}

let idGuia = 0

/**
 * Guía del cursor: dice una explicación corta de un elemento.
 * No interrumpe una lectura en curso; si hay una guía anterior sonando, la reemplaza.
 * Devuelve false si no pudo decirla (sin voz o porque ya se está leyendo otra cosa).
 */
function guia(texto: string): boolean {
  if (!vozSoportada() || estado !== 'reposo') return false
  const limpio = humanizarParaLocutor(texto)
  if (!limpio) return false
  const sintesis = window.speechSynthesis
  sintesis.cancel()
  const voz = elegirVoz(sintesis.getVoices())
  const u = new SpeechSynthesisUtterance(limpio)
  u.lang = voz?.lang ?? 'es-CO'
  if (voz) u.voice = voz
  u.rate = Math.min(1.1, Math.max(0.85, velocidad))
  u.pitch = 0.95
  idGuia++
  sintesis.speak(u)
  return true
}

/** Controlador compartido: todos los botones de escucha de la app quedan sincronizados. */
export const lecturaVoz = {
  get estado(): EstadoLectura {
    return estado
  },
  get velocidad(): number {
    return velocidad
  },
  suscribir(oyente: Oyente): () => void {
    oyentes.add(oyente)
    return () => {
      oyentes.delete(oyente)
    }
  },
  leer,
  leerSegmentos,
  guia,
  detener,
  alternarPausa,
  fijarVelocidad(v: number) {
    velocidad = v
  },
}
