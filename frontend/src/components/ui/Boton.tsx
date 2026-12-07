import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import estilos from './Boton.module.css'

export type VarianteBoton = 'primario' | 'secundario' | 'peligro' | 'sutil'

export interface PropsBoton extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBoton
  /** Muestra un indicador e ignora los clics mientras dura la operación. */
  cargando?: boolean
  /**
   * Bloquea el botón sin quitarle el foco (`aria-disabled`). Usar cuando el propio botón
   * puede quedar bloqueado tras pulsarlo (p. ej. "Siguiente" al llegar a la última página):
   * con `disabled`, el navegador pierde el foco del teclado.
   */
  noDisponible?: boolean
  icono?: ReactNode
}

export function Boton({
  variante = 'secundario',
  cargando = false,
  noDisponible = false,
  icono,
  className,
  children,
  onClick,
  type = 'button',
  ...resto
}: PropsBoton) {
  const bloqueado = cargando || noDisponible

  const alPulsar = (evento: MouseEvent<HTMLButtonElement>) => {
    if (bloqueado) {
      evento.preventDefault()
      return
    }
    onClick?.(evento)
  }

  return (
    <button
      {...resto}
      type={type}
      onClick={alPulsar}
      aria-disabled={bloqueado || undefined}
      aria-busy={cargando || undefined}
      className={[estilos.boton, estilos[variante], className].filter(Boolean).join(' ')}
    >
      {cargando ? (
        <LoaderCircle className={estilos.girando} aria-hidden="true" size={16} />
      ) : (
        icono
      )}
      {children}
    </button>
  )
}
