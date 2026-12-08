import { X } from 'lucide-react'
import { Boton } from './Boton'
import estilos from './FiltrosAplicados.module.css'

export interface FiltroAplicado {
  clave: string
  nombre: string
  valor: string
  alQuitar: () => void
}

interface PropsFiltrosAplicados {
  /** Total de coincidencias; null mientras no ha llegado la primera respuesta. */
  total: number | null
  nombres: { singular: string; plural: string }
  filtros: FiltroAplicado[]
  /** Si hay algo que limpiar (también la pestaña elegida), se ofrece "Limpiar filtros". */
  hayFiltros: boolean
  alLimpiar: () => void
}

/** Franja superior del listado: cuántos registros hay y qué filtros los acotan, cada uno con su ✕. */
export function FiltrosAplicados({ total, nombres, filtros, hayFiltros, alLimpiar }: PropsFiltrosAplicados) {
  return (
    <>
      <p className={estilos.total} aria-live="polite">
        {total !== null && (
          <>
            <span className={estilos.cifra}>{total}</span> {total === 1 ? nombres.singular : nombres.plural}
          </>
        )}
      </p>
      {filtros.length > 0 && (
        <ul className={estilos.lista} aria-label="Filtros aplicados">
          {filtros.map((filtro) => (
            <li key={filtro.clave} className={estilos.filtro}>
              <span className={estilos.nombre}>{filtro.nombre}:</span>
              <span className={estilos.valor}>{filtro.valor}</span>
              <button
                type="button"
                className={estilos.quitar}
                onClick={filtro.alQuitar}
                aria-label={`Quitar filtro ${filtro.nombre}: ${filtro.valor}`}
              >
                <X aria-hidden="true" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {hayFiltros && (
        <Boton variante="sutil" className={estilos.limpiar} onClick={alLimpiar}>
          Limpiar filtros
        </Boton>
      )}
    </>
  )
}
