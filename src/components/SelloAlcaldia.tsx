/** Sello «Prototipo para el reto de la Alcaldía de Barranquilla»: deja claro que no es una app oficial de la Alcaldía. */
export function SelloAlcaldia({ className = '' }: { className?: string }) {
  return (
    <div className={`sello-alc ${className}`}>
      <span className="sello-alc-txt">Prototipo para el reto de la</span>
      <img className="alc-azul" src="/marca/alcaldia-barranquilla.png" alt="Alcaldía de Barranquilla" width="240" height="53" />
      <img className="alc-blanco" src="/marca/alcaldia-barranquilla-blanco.png" alt="Alcaldía de Barranquilla" width="240" height="53" />
    </div>
  )
}
