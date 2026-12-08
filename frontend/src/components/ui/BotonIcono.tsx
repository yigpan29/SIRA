import type { ComponentPropsWithRef, ReactNode } from 'react'
import { useTooltipDescartable } from '../../hooks/useTooltipDescartable'
import estilos from './BotonIcono.module.css'
import tooltip from './Tooltip.module.css'

export interface PropsBotonIcono extends Omit<ComponentPropsWithRef<'button'>, 'aria-label' | 'children'> {
  /** Nombre accesible y texto del tooltip: un verbo con su objeto ("Contraer menú"). */
  etiqueta: string
  icono: ReactNode
  /** Dónde aparece el tooltip respecto al botón. */
  ladoTooltip?: 'abajo' | 'abajoInicio' | 'abajoFin' | 'derecha' | 'izquierda'
}

/** Botón solo con icono. Su nombre se anuncia y se muestra como tooltip al pasar o enfocar. */
export function BotonIcono({ etiqueta, icono, ladoTooltip = 'abajo', className, type = 'button', ...resto }: PropsBotonIcono) {
  const descartable = useTooltipDescartable<HTMLButtonElement>()

  return (
    <button
      {...resto}
      data-tooltip-oculto={descartable['data-tooltip-oculto']}
      onKeyDown={(evento) => {
        descartable.onKeyDown(evento)
        resto.onKeyDown?.(evento)
      }}
      onMouseLeave={(evento) => {
        descartable.onMouseLeave()
        resto.onMouseLeave?.(evento)
      }}
      onBlur={(evento) => {
        descartable.onBlur(evento)
        resto.onBlur?.(evento)
      }}
      type={type}
      aria-label={etiqueta}
      className={[estilos.boton, tooltip.anfitrion, className].filter(Boolean).join(' ')}
    >
      {icono}
      <span className={`${tooltip.tooltip} ${tooltip[ladoTooltip]}`} aria-hidden="true">
        {etiqueta}
      </span>
    </button>
  )
}
