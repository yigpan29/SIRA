import type { ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import type { VarianteBoton } from './Boton'
import estilos from './Boton.module.css'

interface PropsEnlaceBoton extends LinkProps {
  variante?: VarianteBoton
  icono?: ReactNode
}

/** Navegación con apariencia de botón (p. ej. "Ir al dashboard"). Semánticamente es un enlace. */
export function EnlaceBoton({ variante = 'secundario', icono, className, children, ...resto }: PropsEnlaceBoton) {
  return (
    <Link {...resto} className={[estilos.boton, estilos[variante], estilos.enlace, className].filter(Boolean).join(' ')}>
      {icono}
      {children}
    </Link>
  )
}
