import type { ReactNode } from 'react'
import estilos from './Insignia.module.css'

export type TonoInsignia = 'neutro' | 'info' | 'exito' | 'advertencia' | 'critico'

interface PropsInsignia {
  tono?: TonoInsignia
  /** Icono obligatorio junto al texto: el estado no depende solo del color (PRD §11). */
  icono?: ReactNode
  children: ReactNode
}

export function Insignia({ tono = 'neutro', icono, children }: PropsInsignia) {
  return (
    <span className={`${estilos.insignia} ${estilos[tono]}`}>
      {icono && <span aria-hidden="true" className={estilos.icono}>{icono}</span>}
      {children}
    </span>
  )
}
