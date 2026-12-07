import { useState, type FocusEvent, type KeyboardEvent } from 'react'

/**
 * Permite ocultar con Esc un tooltip que aparece al pasar el puntero o al enfocar (WCAG
 * 1.4.13), sin mover el foco. El tooltip vuelve a estar disponible al salir del elemento.
 * Devuelve las props para el elemento anfitrión del tooltip.
 */
export function useTooltipDescartable<T extends HTMLElement>() {
  const [descartado, setDescartado] = useState(false)

  return {
    'data-tooltip-oculto': descartado || undefined,
    onKeyDown: (evento: KeyboardEvent<T>) => {
      if (evento.key === 'Escape') setDescartado(true)
    },
    onMouseLeave: () => setDescartado(false),
    onBlur: (evento: FocusEvent<T>) => {
      if (!evento.currentTarget.contains(evento.relatedTarget)) setDescartado(false)
    },
  }
}
