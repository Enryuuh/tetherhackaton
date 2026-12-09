import { useState } from 'react'

interface Props {
  onEntrar: (email: string, password: string) => Promise<void>
  /** Si Supabase no responde (sin internet en la demo): entrar como funcionario sin filas de hogares */
  onDemo?: () => void
  onCerrar: () => void
}

/** Inicio de sesión del funcionario (Supabase Auth). Las cuentas las crea el administrador; no hay registro abierto. */
export default function Login({ onEntrar, onDemo, onCerrar }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [sinRed, setSinRed] = useState(false)
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError('')
    try {
      await onEntrar(email.trim(), password)
    } catch (err) {
      const m = (err as Error).message
      setSinRed(err instanceof TypeError)
      setError(err instanceof TypeError ? 'No hay conexión con Supabase.' : m)
    } finally {
      setEnviando(false)
    }
  }
  return (
    <div className="login-fondo" role="dialog" aria-modal="true" aria-labelledby="login-titulo">
      <form className="login card" onSubmit={enviar}>
        <button type="button" className="close" onClick={onCerrar} aria-label="Cerrar">
          ×
        </button>
        <h2 id="login-titulo">Acceso de funcionario</h2>
        <p className="small muted">El detalle por inmueble y por hogar es solo para funcionarios (Ley 1581 de 2012). La consulta pública no necesita cuenta.</p>
        <label className="ctl">
          <span>Correo</span>
          <input className="buscar" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="ctl">
          <span>Contraseña</span>
          <input className="buscar" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <div className="small aviso-dato">{error}</div>}
        <button className="run" type="submit" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
        {onDemo && (
          <button type="button" className="btn" onClick={onDemo}>
            {sinRed ? 'Sin conexión: entrar en modo demo' : 'Entrar en modo demo'} (sin filas de hogares)
          </button>
        )}
      </form>
    </div>
  )
}
