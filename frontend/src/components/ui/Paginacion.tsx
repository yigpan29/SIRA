import { useId } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { FILAS_POR_PAGINA } from '../../lib/ordenListado'
import { Boton } from './Boton'
import estilos from './Paginacion.module.css'

interface PropsPaginacion {
  pagina: number
  totalPaginas: number
  alCambiar: (pagina: number) => void
  /** Total de registros: con él se muestra el tramo visible ("21–40 de 57 productos"). */
  total?: number
  porPagina?: number
  nombres?: { singular: string; plural: string }
  /** Si se indica, se ofrece elegir cuántas filas ver por página. */
  alCambiarPorPagina?: (porPagina: number) => void
  opcionesPorPagina?: readonly number[]
}

function tramo(pagina: number, porPagina: number, total: number, nombres: { singular: string; plural: string }) {
  const nombre = total === 1 ? nombres.singular : nombres.plural
  if (total === 0) return `0 ${nombres.plural}`
  const desde = Math.min((pagina - 1) * porPagina + 1, total)
  const hasta = Math.min(pagina * porPagina, total)
  return desde === 1 && hasta === total ? `${total} ${nombre}` : `${desde}–${hasta} de ${total} ${nombre}`
}

export function Paginacion({
  pagina,
  totalPaginas,
  alCambiar,
  total,
  porPagina = FILAS_POR_PAGINA[0],
  nombres = { singular: 'registro', plural: 'registros' },
  alCambiarPorPagina,
  opcionesPorPagina = FILAS_POR_PAGINA,
}: PropsPaginacion) {
  const idFilas = useId()
  const conTotal = total !== undefined
  const variasPaginas = totalPaginas > 1
  // Elegir filas por página solo tiene sentido si hay más registros que la opción mínima.
  const conSelector = alCambiarPorPagina !== undefined && conTotal && total > opcionesPorPagina[0]
  // Con todo en una página no hay nada que paginar: el total ya lo dice la franja del listado.
  if (!variasPaginas && !conSelector) return null

  return (
    <nav className={estilos.paginacion} aria-label="Paginación">
      {conTotal && (
        <p className={estilos.tramo} aria-live="polite">
          {tramo(pagina, porPagina, total, nombres)}
        </p>
      )}
      <div className={estilos.controles}>
        {conSelector && alCambiarPorPagina && (
          <div className={estilos.filas}>
            <label htmlFor={idFilas}>Filas por página</label>
            <select
              id={idFilas}
              className={estilos.selector}
              value={porPagina}
              onChange={(evento) => alCambiarPorPagina(Number(evento.target.value))}
            >
              {opcionesPorPagina.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {opcion}
                </option>
              ))}
            </select>
          </div>
        )}
        {variasPaginas && (
          <div className={estilos.paginas}>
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
          </div>
        )}
      </div>
    </nav>
  )
}
