import type { ReactNode } from 'react'
import estilos from './EstadoVacio.module.css'

interface PropsEstadoVacio {
  icono?: ReactNode
  titulo: string
  descripcion?: ReactNode
  /** Siguiente paso sugerido: un vacío es una invitación a actuar. */
  accion?: ReactNode
}

export function EstadoVacio({ icono, titulo, descripcion, accion }: PropsEstadoVacio) {
  return (
    <div className={estilos.vacio}>
      {icono && <div className={estilos.icono} aria-hidden="true">{icono}</div>}
      <h2 className={estilos.titulo}>{titulo}</h2>
      {descripcion && <div className={estilos.descripcion}>{descripcion}</div>}
      {accion && <div className={estilos.accion}>{accion}</div>}
    </div>
  )
}
