import type { ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { useTooltipDescartable } from '../../hooks/useTooltipDescartable'
import estilos from './BotonIcono.module.css'
import tooltip from './Tooltip.module.css'

interface PropsEnlaceIcono extends Omit<LinkProps, 'aria-label' | 'children'> {
  /** Nombre accesible y texto del tooltip: un verbo con su objeto ("Abrir ficha de …"). */
  etiqueta: string
  icono: ReactNode
  ladoTooltip?: 'abajo' | 'abajoInicio' | 'abajoFin' | 'derecha' | 'izquierda'
}

/** Navegación solo con icono: el aspecto de `BotonIcono`, pero semánticamente un enlace. */
export function EnlaceIcono({ etiqueta, icono, ladoTooltip = 'abajo', className, ...resto }: PropsEnlaceIcono) {
  const descartable = useTooltipDescartable<HTMLAnchorElement>()

  return (
    <Link
      {...resto}
      data-tooltip-oculto={descartable['data-tooltip-oculto']}
      onKeyDown={descartable.onKeyDown}
      onMouseLeave={descartable.onMouseLeave}
      onBlur={descartable.onBlur}
      aria-label={etiqueta}
      className={[estilos.boton, tooltip.anfitrion, className].filter(Boolean).join(' ')}
    >
      {icono}
      <span className={`${tooltip.tooltip} ${tooltip[ladoTooltip]}`} aria-hidden="true">
        {etiqueta}
      </span>
    </Link>
  )
}
