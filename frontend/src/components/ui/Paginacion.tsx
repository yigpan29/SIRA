import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Boton } from './Boton'
import estilos from './Paginacion.module.css'

interface PropsPaginacion {
  pagina: number
  totalPaginas: number
  alCambiar: (pagina: number) => void
}

/** No se muestra cuando todo cabe en una página. */
export function Paginacion({ pagina, totalPaginas, alCambiar }: PropsPaginacion) {
  if (totalPaginas <= 1) return null

  return (
    <nav className={estilos.paginacion} aria-label="Paginación">
      <Boton
        variante="secundario"
        icono={<ChevronLeft aria-hidden="true" size={16} />}
        noDisponible={pagina <= 1}
        onClick={() => alCambiar(pagina - 1)}
      >
        Anterior
      </Boton>
      <p className={estilos.texto}>
        Página {pagina} de {totalPaginas}
      </p>
      <Boton
        variante="secundario"
        noDisponible={pagina >= totalPaginas}
        onClick={() => alCambiar(pagina + 1)}
      >
        Siguiente
        <ChevronRight aria-hidden="true" size={16} />
      </Boton>
    </nav>
  )
}
