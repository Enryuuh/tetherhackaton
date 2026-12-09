import type { InformeLimpieza } from '../data/reto'

const lista = (ids: string[], max = 6) => (ids.length > max ? `${ids.slice(0, max).join(', ')} y ${ids.length - max} más` : ids.join(', '))

/** Qué se encontró y qué se hizo con cada error del sample (criterio de calidad técnica). */
export default function LimpiezaPanel({ inf }: { inf: InformeLimpieza }) {
  const filas: [string, string, string][] = [
    ['Filas duplicadas', `${inf.duplicados.length}`, inf.duplicados.length ? `Se conserva la primera de ${lista(inf.duplicados)}.` : 'Ninguna.'],
    [
      'Latitud y longitud invertidas',
      `${inf.coordenadasInvertidas.length}`,
      inf.coordenadasInvertidas.length ? `Caían fuera de Colombia; al intercambiarlas caen en su zona: ${lista(inf.coordenadasInvertidas)}.` : 'Ninguna.',
    ],
    [
      'Barrios en MAYÚSCULAS',
      `${inf.barriosCorregidos.reduce((a, b) => a + b.filas, 0)}`,
      inf.barriosCorregidos.map((b) => `${b.de} → ${b.a}`).join('; ') || 'Ninguno.',
    ],
    ['Material vacío', `${inf.vaciosMaterial.length}`, 'Se marca «sin dato», cuenta con un valor conservador (0,6) y se pide visita técnica.'],
    ['Estado estructural vacío', `${inf.vaciosEstado.length}`, 'Igual: valor conservador 0,6, marcado y con visita técnica en el plan.'],
    [
      'Construcciones de 2026',
      `${inf.construccionesNuevas}`,
      `Construcciones nuevas en zona de amenaza; ${inf.nuevasSinVisita} sin visita técnica. Su zona recibe «control de la ocupación».`,
    ],
    ['Inmuebles sin personas', `${inf.sinPersonas}`, 'Se conservan en el mapa; su riesgo no suma personas a la prioridad.'],
  ]
  if (inf.personasInconsistentes.length)
    filas.push(['Personas ≠ suma de hogares', `${inf.personasInconsistentes.length}`, `Se usa la suma de hogares.csv: ${lista(inf.personasInconsistentes)}.`])
  if (inf.descartados.length) filas.push(['Coordenadas imposibles', `${inf.descartados.length}`, `Descartadas: ${lista(inf.descartados)}.`])
  return (
    <div className="limpieza">
      <p className="small">
        Se leyeron <b>{inf.filasLeidas.toLocaleString('es-CO')}</b> filas de inmuebles y <b>{inf.hogares.toLocaleString('es-CO')}</b> hogares. Quedan{' '}
        <b>{inf.inmueblesFinales.toLocaleString('es-CO')}</b> inmuebles limpios. {inf.hogaresNotificables.toLocaleString('es-CO')} hogares autorizaron mensajes.
      </p>
      <table className="tabla-ind">
        <tbody>
          {filas.map(([q, n, como]) => (
            <tr key={q}>
              <td>{q}</td>
              <td>
                <b>{n}</b>
              </td>
              <td className="small">{como}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
