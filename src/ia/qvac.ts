/**
 * Cliente del servidor local de QVAC (`qvac serve --openai`, API compatible con OpenAI).
 * Toda la inferencia corre en hardware propio: el portátil del Distrito o un equipo que se alcanza
 * por P2P con Holesail. No hay ninguna API de IA en la nube.
 *
 * Configuración (opcional) en .env.local:
 *   VITE_QVAC_URL=/qvac/v1 en desarrollo (proxy de Vite) o http://127.0.0.1:11435/v1 en el build
 *   VITE_QVAC_MODELO=asistente                (alias de qvac/qvac.config.json)
 */
// En desarrollo se usa el proxy de Vite (/qvac → 127.0.0.1:11435), que permite el streaming.
export const QVAC_URL = ((import.meta.env.VITE_QVAC_URL as string | undefined) ?? (import.meta.env.DEV ? '/qvac/v1' : 'http://127.0.0.1:11435/v1')).replace(/\/$/, '')
/** QVAC no manda CORS en streaming: solo se transmite en vivo cuando se llama por el mismo origen. */
const STREAMING = QVAC_URL.startsWith('/')
export const QVAC_MODELO = (import.meta.env.VITE_QVAC_MODELO as string | undefined) ?? 'asistente'

export interface LlamadaHerramienta {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

export type Mensaje =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: LlamadaHerramienta[] }
  | { role: 'tool'; tool_call_id: string; content: string }

export interface Herramienta {
  type: 'function'
  function: { name: string; description: string; parameters: Record<string, unknown> }
}

export interface Estadisticas {
  tokens: number
  ms: number
}

/** ¿Está el servidor de QVAC encendido y con el modelo disponible? */
export async function estadoQvac(): Promise<{ ok: boolean; modelos: string[] }> {
  try {
    const r = await fetch(`${QVAC_URL}/models`, { signal: AbortSignal.timeout(3000) })
    if (!r.ok) return { ok: false, modelos: [] }
    const j = (await r.json()) as { data?: { id: string }[] }
    return { ok: true, modelos: (j.data ?? []).map((m) => m.id) }
  } catch {
    return { ok: false, modelos: [] }
  }
}

/**
 * Una vuelta de chat con herramientas, en streaming (SSE): `alEscribir` recibe el texto visible acumulado
 * a medida que el modelo lo genera. Devuelve el mensaje completo (texto o llamadas a herramientas).
 */
export async function chat(
  mensajes: Mensaje[],
  herramientas: Herramienta[],
  alEscribir?: (textoVisible: string) => void,
  senal?: AbortSignal,
): Promise<{ mensaje: Extract<Mensaje, { role: 'assistant' }>; stats: Estadisticas }> {
  const t0 = performance.now()
  const r = await fetch(`${QVAC_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: QVAC_MODELO, messages: mensajes, tools: herramientas, tool_choice: 'auto', temperature: 0.2, stream: STREAMING }),
    signal: senal,
  })
  if (!r.ok || !r.body) throw new Error(`QVAC respondió ${r.status}: ${(await r.text()).slice(0, 200)}`)
  if (!STREAMING) {
    const j = await r.json()
    const m = j.choices?.[0]?.message ?? {}
    const visible = textoVisible(m.content ?? '')
    if (visible) alEscribir?.(visible)
    return {
      mensaje: { role: 'assistant', content: visible || null, tool_calls: m.tool_calls?.length ? m.tool_calls : undefined },
      stats: { tokens: j.usage?.completion_tokens ?? 0, ms: performance.now() - t0 },
    }
  }

  let texto = ''
  let trozos = 0
  let tokensUso = 0
  const llamadas: LlamadaHerramienta[] = []
  const lector = r.body.pipeThrough(new TextDecoderStream()).getReader()
  let resto = ''
  for (;;) {
    const { value, done } = await lector.read()
    if (done) break
    resto += value
    const lineas = resto.split('\n')
    resto = lineas.pop() ?? ''
    for (const linea of lineas) {
      const l = linea.trim()
      if (!l.startsWith('data:')) continue
      const datos = l.slice(5).trim()
      if (datos === '[DONE]') continue
      let j: {
        choices?: { delta?: { content?: string | null; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[]
        usage?: { completion_tokens?: number }
      }
      try {
        j = JSON.parse(datos)
      } catch {
        continue
      }
      if (j.usage?.completion_tokens) tokensUso = j.usage.completion_tokens
      const d = j.choices?.[0]?.delta
      if (!d) continue
      if (d.content) {
        texto += d.content
        trozos++
        alEscribir?.(textoVisible(texto))
      }
      // Las llamadas a herramientas llegan por partes: se arman por índice
      for (const t of d.tool_calls ?? []) {
        const k = t.index ?? llamadas.length
        const ll = (llamadas[k] ??= { id: '', type: 'function', function: { name: '', arguments: '' } })
        if (t.id) ll.id = t.id
        if (t.function?.name) ll.function.name += t.function.name
        if (t.function?.arguments) ll.function.arguments += t.function.arguments
      }
    }
  }
  const tool_calls = llamadas.filter(Boolean).map((ll, k) => ({ ...ll, id: ll.id || `llamada_${k}` }))
  return {
    mensaje: { role: 'assistant', content: textoVisible(texto) || null, tool_calls: tool_calls.length ? tool_calls : undefined },
    stats: { tokens: tokensUso || trozos, ms: performance.now() - t0 },
  }
}

/** Qwen3 puede escribir su razonamiento entre <think>…</think>: no se muestra (tampoco a medio escribir). */
export function textoVisible(t: string): string {
  return t
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/<think>[\s\S]*$/, '')
    .trimStart()
}
