import type { ReactNode } from 'react'
import estilos from './EncabezadoPagina.module.css'

interface PropsEncabezadoPagina {
  titulo: string
  descripcion?: string
  /** Icono del módulo, el mismo del menú lateral (decorativo: el título ya lo nombra). */
  icono?: ReactNode
  /** Acciones principales de la página (p. ej. "Registrar producto"). */
  acciones?: ReactNode
}

export function EncabezadoPagina({ titulo, descripcion, icono, acciones }: PropsEncabezadoPagina) {
  return (
    <header className={estilos.encabezado}>
      <div className={estilos.identidad}>
        {icono && (
          <span className={estilos.icono} aria-hidden="true">
            {icono}
          </span>
        )}
        <div className={estilos.textos}>
          <h1 className={estilos.titulo}>{titulo}</h1>
          {descripcion && <p className={estilos.descripcion}>{descripcion}</p>}
        </div>
      </div>
      {acciones && <div className={estilos.acciones}>{acciones}</div>}
    </header>
  )
}
