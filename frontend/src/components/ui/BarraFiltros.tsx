import type { FormEvent, ReactNode } from 'react'
import { Boton } from './Boton'
import estilos from './BarraFiltros.module.css'

interface PropsBarraFiltros {
  children: ReactNode
  alAplicar: () => void
  alLimpiar?: () => void
  etiqueta?: string
}

/** Agrupa los filtros de un listado; Enter en cualquier campo aplica los filtros. */
export function BarraFiltros({ children, alAplicar, alLimpiar, etiqueta = 'Filtros' }: PropsBarraFiltros) {
  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    alAplicar()
  }

  return (
    <form className={estilos.barra} role="search" aria-label={etiqueta} onSubmit={enviar}>
      <div className={estilos.campos}>{children}</div>
      <div className={estilos.acciones}>
        <Boton variante="primario" type="submit">
          Aplicar filtros
        </Boton>
        {alLimpiar && (
          <Boton variante="sutil" onClick={alLimpiar}>
            Limpiar
          </Boton>
        )}
      </div>
    </form>
  )
}
