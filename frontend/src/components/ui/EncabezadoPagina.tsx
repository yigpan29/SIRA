import type { ReactNode } from 'react'
import estilos from './EncabezadoPagina.module.css'

interface PropsEncabezadoPagina {
  titulo: string
  descripcion?: string
  /** Acciones principales de la página (p. ej. "Registrar producto"). */
  acciones?: ReactNode
}

export function EncabezadoPagina({ titulo, descripcion, acciones }: PropsEncabezadoPagina) {
  return (
    <header className={estilos.encabezado}>
      <div className={estilos.textos}>
        <h1 className={estilos.titulo}>{titulo}</h1>
        {descripcion && <p className={estilos.descripcion}>{descripcion}</p>}
      </div>
      {acciones && <div className={estilos.acciones}>{acciones}</div>}
    </header>
  )
}
