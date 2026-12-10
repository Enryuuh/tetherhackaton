import type { Fila } from './reto'

/**
 * Cliente mínimo de Supabase (Auth + PostgREST con fetch, sin dependencias).
 * Configuración en .env.local (no se sube) o en las variables de entorno de Vercel:
 *   VITE_SUPABASE_URL=https://miclpsqgufsnvmuoqtzk.supabase.co
 *   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…   (clave pública: segura en el navegador; la protección es RLS)
 * Sin estas variables la app funciona igual con los datos estáticos y el rol funcionario entra en modo demo.
 */
const URL_SB = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '')
const CLAVE = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabaseConfigurado = !!(URL_SB && CLAVE)

export interface Sesion {
  token: string
  userId: string
  email: string
  expira: number
}

const LLAVE_SESION = 'bp-sesion'

export function sesionGuardada(): Sesion | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(LLAVE_SESION) ?? 'null') as Sesion | null
    return s && s.expira > Date.now() ? s : null
  } catch {
    return null
  }
}

export function cerrarSesion() {
  sessionStorage.removeItem(LLAVE_SESION)
}

async function pedir(ruta: string, init: RequestInit = {}, token?: string): Promise<Response> {
  if (!supabaseConfigurado) throw new Error('Supabase no está configurado')
  const headers = new Headers(init.headers)
  headers.set('apikey', CLAVE!)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  return fetch(`${URL_SB}${ruta}`, { ...init, headers })
}

/** Inicio de sesión de funcionario con correo y contraseña (cuentas creadas por el administrador). */
export async function iniciarSesion(email: string, password: string): Promise<Sesion> {
  const r = await pedir('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error_description || j.msg || 'Correo o contraseña incorrectos')
  const s: Sesion = { token: j.access_token, userId: j.user?.id, email: j.user?.email ?? email, expira: Date.now() + (j.expires_in ?? 3600) * 1000 }
  sessionStorage.setItem(LLAVE_SESION, JSON.stringify(s))
  return s
}

/** ¿La cuenta está en la tabla funcionarios? RLS solo deja ver la fila propia: si vuelve una fila, es funcionario. */
export async function esFuncionario(s: Sesion): Promise<boolean> {
  const r = await pedir('/rest/v1/funcionarios?select=user_id&limit=1', {}, s.token)
  return r.ok && ((await r.json()) as unknown[]).length === 1
}

/** Lee todas las filas de una tabla o vista paginando de a 1.000 (límite por defecto de PostgREST). */
async function leerTodo(tabla: string, token?: string, consulta = 'select=*'): Promise<Fila[]> {
  const out: Fila[] = []
  for (let desde = 0; ; desde += 1000) {
    const r = await pedir(`/rest/v1/${tabla}?${consulta}`, { headers: { 'Range-Unit': 'items', Range: `${desde}-${desde + 999}` } }, token)
    if (!r.ok) throw new Error(`No se pudo leer ${tabla} (${r.status})`)
    const filas = (await r.json()) as Record<string, unknown>[]
    out.push(...filas.map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v == null ? '' : v === true ? 'True' : v === false ? 'False' : String(v)]))))
    if (filas.length < 1000) return out
  }
}

/** Filas de hogares (teléfono enmascarado, canal, autorización). RLS: solo funcionarios. */
export const leerHogares = (s: Sesion) => leerTodo('hogares', s.token, 'select=*&order=id_hogar')

export interface Visita {
  id?: number
  id_inmueble: string
  fecha: string
  estado_estructural: 'Bueno' | 'Regular' | 'Malo' | null
  material_predominante: string | null
  notas: string
}

export async function leerVisitas(s: Sesion): Promise<Visita[]> {
  const filas = await leerTodo('visitas', s.token, 'select=id,id_inmueble,fecha,estado_estructural,material_predominante,notas&order=fecha,id')
  return filas.map((f) => ({
    id: Number(f.id),
    id_inmueble: f.id_inmueble,
    fecha: f.fecha,
    estado_estructural: (f.estado_estructural || null) as Visita['estado_estructural'],
    material_predominante: f.material_predominante || null,
    notas: f.notas,
  }))
}

export async function registrarVisita(s: Sesion, v: Visita): Promise<Visita> {
  const r = await pedir('/rest/v1/visitas', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(v) }, s.token)
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error(j?.message ?? 'No se pudo guardar la visita')
  return j[0]
}

/** Auditoría: deja constancia de cada envío de alerta (quién, cuándo, a cuántos, por qué canal). */
export async function registrarEnvio(s: Sesion, e: { id_zona: string; hora: string; mensajes: number; canales: Record<string, number> }) {
  const r = await pedir('/rest/v1/envios_alerta', { method: 'POST', body: JSON.stringify(e) }, s.token)
  if (!r.ok) throw new Error('No se pudo registrar el envío')
}

export type EstadoCita = 'agendada' | 'confirmada' | 'realizada' | 'reprogramada' | 'no_contactado' | 'cancelada'

export interface Cita {
  id: number
  id_inmueble: string
  id_hogar?: string | null
  fecha: string
  franja: 'manana' | 'tarde'
  canal: 'Visita presencial' | 'Llamada' | 'WhatsApp' | 'SMS'
  canal_sugerido?: 'Visita presencial' | 'Llamada' | 'WhatsApp' | 'SMS' | null
  urgencia: 'inmediata' | 'prioritaria' | 'programada'
  estado: EstadoCita
  motivo: string
  notas: string
}

export async function leerCitas(s: Sesion): Promise<Cita[]> {
  const r = await pedir('/rest/v1/citas?select=id,id_inmueble,id_hogar,fecha,franja,canal,canal_sugerido,urgencia,estado,motivo,notas&order=fecha.asc,id.desc', {}, s.token)
  if (!r.ok) return []
  return (await r.json()) as Cita[]
}

export async function crearCitaSupabase(s: Sesion, c: Omit<Cita, 'id' | 'estado'>): Promise<Cita> {
  const r = await pedir('/rest/v1/citas', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(c) }, s.token)
  const j = await r.json().catch(() => null)
  if (!r.ok || !Array.isArray(j) || !j[0]) throw new Error(j?.message ?? 'No se pudo guardar la cita en Supabase')
  return j[0] as Cita
}

export async function actualizarCitaSupabase(s: Sesion, id: number, cambios: Partial<Pick<Cita, 'estado' | 'fecha' | 'franja' | 'canal' | 'notas'>>): Promise<Cita> {
  const r = await pedir(
    `/rest/v1/citas?id=eq.${id}`,
    { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ ...cambios, actualizado: new Date().toISOString() }) },
    s.token,
  )
  const j = await r.json().catch(() => null)
  if (!r.ok || !Array.isArray(j) || !j[0]) throw new Error(j?.message ?? 'No se pudo actualizar la cita')
  return j[0] as Cita
}
