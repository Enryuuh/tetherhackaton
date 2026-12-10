import { SelloAlcaldia } from './SelloAlcaldia'
import { useState } from 'react'

interface Props {
  onEntrar: (email: string, password: string) => Promise<void>
  /** Acceso de prueba sin cuenta (hackatón): funcionario sin filas de hogares */
  onDemo?: () => void
  onCerrar?: () => void
  /** Pantalla completa de acceso (la herramienta interna no se ve sin sesión) */
  pantalla?: boolean
  /** Supabase configurado: se muestra el formulario con correo y contraseña */
  conCuenta?: boolean
}

/** Acceso del funcionario. Las cuentas reales las crea el administrador en Supabase; no hay registro abierto. */
export default function Login({ onEntrar, onDemo, onCerrar, pantalla, conCuenta = true }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [verCuenta, setVerCuenta] = useState(!onDemo)
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError('')
    try {
      await onEntrar(email.trim(), password)
    } catch (err) {
      setError(err instanceof TypeError ? 'No hay conexión con Supabase. Usa el acceso de prueba.' : (err as Error).message)
    } finally {
      setEnviando(false)
    }
  }
  return (
    <div className={pantalla ? 'login-fondo login-pantalla' : 'login-fondo'} role="dialog" aria-modal="true" aria-labelledby="login-titulo">
      <form className="login card" onSubmit={enviar}>
        {onCerrar && (
          <button type="button" className="close" onClick={onCerrar} aria-label="Cerrar">
            ×
          </button>
        )}
        {pantalla && (
          <img
            className="login-logo"
            src={document.documentElement.dataset.theme === 'dark' ? '/marca/previene-quilla-dark.svg' : '/marca/previene-quilla.svg'}
            alt="Previene Quilla"
            width="290"
            height="92"
          />
        )}
        <h2 id="login-titulo">Acceso de funcionario</h2>
        <p className="small muted">Herramienta interna de la Alcaldía para planear la prevención del riesgo. Los datos por inmueble y por hogar son solo para funcionarios (Ley 1581 de 2012).</p>
        {onDemo && (
          <button type="button" className="run" onClick={onDemo}>
            Entrar como funcionario de prueba
          </button>
        )}
        {onDemo && <p className="small muted login-nota">Un clic, sin correo ni contraseña. Ves todo menos las filas de hogares.</p>}
        {conCuenta && onDemo && !verCuenta && (
          <button type="button" className="btn" onClick={() => setVerCuenta(true)}>
            Tengo cuenta de funcionario
          </button>
        )}
        {conCuenta && verCuenta && (
          <>
            <label className="ctl">
              <span>Correo</span>
              <input className="buscar" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="ctl">
              <span>Contraseña</span>
              <input className="buscar" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <div className="small aviso-dato">{error}</div>}
            <button className={onDemo ? 'btn' : 'run'} type="submit" disabled={enviando}>
              {enviando ? 'Entrando…' : 'Entrar con mi cuenta'}
            </button>
          </>
        )}
        {pantalla && (
          <a className="small login-publico" href="/consulta">
            ¿Eres ciudadano? Consulta tu barrio aquí →
          </a>
        )}
        {pantalla && <SelloAlcaldia />}
      </form>
    </div>
  )
}
