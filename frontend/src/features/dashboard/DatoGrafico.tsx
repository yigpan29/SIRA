import { useId, type ReactNode } from 'react'
import { useTooltipDescartable } from '../../hooks/useTooltipDescartable'
import tooltip from '../../components/ui/Tooltip.module.css'
import estilos from './DatoGrafico.module.css'

/** Detalle disponible con puntero y teclado; Esc lo descarta sin perder el foco. */
export function DatoGrafico({ texto, className = '', children }: { texto: string; className?: string; children: ReactNode }) {
  const id = useId()
  const anfitrion = useTooltipDescartable<HTMLDivElement>()
  return <div className={`${className} ${tooltip.anfitrion}`} tabIndex={0} aria-describedby={id} {...anfitrion}>
    {children}
    <span id={id} role="tooltip" className={`${tooltip.tooltip} ${estilos.detalle}`}>{texto}</span>
  </div>
}
