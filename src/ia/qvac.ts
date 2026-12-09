/**
 * Cliente del servidor local de QVAC (`qvac serve --openai`, API compatible con OpenAI).
 * Toda la inferencia corre en hardware propio: el portátil del Distrito o un equipo que se alcanza
 * por P2P con Holesail. No hay ninguna API de IA en la nube.
 *
 * Configuración (opcional) en .env.local:
 *   VITE_QVAC_URL=http://127.0.0.1:11435/v1   (por defecto)
 *   VITE_QVAC_MODELO=asistente                (alias de qvac/qvac.config.json)
 */
export const QVAC_URL = ((import.meta.env.VITE_QVAC_URL as string | undefined) ?? 'http://127.0.0.1:11435/v1').replace(/\/$/, '')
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

/** Una vuelta de chat con herramientas. Devuelve el mensaje del asistente (texto o llamadas a herramientas). */
export async function chat(
  mensajes: Mensaje[],
  herramientas: Herramienta[],
  senal?: AbortSignal,
): Promise<{ mensaje: Extract<Mensaje, { role: 'assistant' }>; stats: Estadisticas }> {
  const t0 = performance.now()
  const r = await fetch(`${QVAC_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: QVAC_MODELO, messages: mensajes, tools: herramientas, tool_choice: 'auto', temperature: 0.2 }),
    signal: senal,
  })
  if (!r.ok) throw new Error(`QVAC respondió ${r.status}: ${(await r.text()).slice(0, 200)}`)
  const j = await r.json()
  const m = j.choices?.[0]?.message ?? {}
  return {
    mensaje: { role: 'assistant', content: limpiarPensamiento(m.content ?? null), tool_calls: m.tool_calls?.length ? m.tool_calls : undefined },
    stats: { tokens: j.usage?.completion_tokens ?? 0, ms: performance.now() - t0 },
  }
}

/** Qwen3 puede devolver su razonamiento entre <think>…</think>: no se muestra. */
export function limpiarPensamiento(t: string | null): string | null {
  if (t == null) return null
  return t.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
}
