import { useId, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { Alerta } from './Alerta'
import { Boton } from './Boton'
import { EstadoVacio } from './EstadoVacio'
import { IndicadorCarga } from './IndicadorCarga'
import estilos from './Tabla.module.css'

export interface ColumnaTabla<T> {
  clave: string
  encabezado: string
  celda: (fila: T) => ReactNode
  /** 'fin' para cifras: se alinean a la derecha con dígitos tabulares. */
  alineacion?: 'inicio' | 'fin'
  /** Campo de orden que entiende la API; si se indica, el encabezado ordena la tabla. */
  orden?: string
  /** 'secundaria': se oculta en pantallas estrechas para no obligar a desplazarse en horizontal. */
  prioridad?: 'principal' | 'secundaria'
}

export interface OrdenTabla {
  campo: string
  descendente: boolean
}

interface PropsTabla<T> {
  /** Se presenta como `<caption>`; oculto visualmente si `tituloVisible` es false. */
  titulo: string
  tituloVisible?: boolean
  columnas: ColumnaTabla<T>[]
  filas: T[]
  claveFila: (fila: T) => string | number
  cargando?: boolean
  error?: string | null
  alReintentar?: () => void
  vacio: { titulo: string; descripcion?: ReactNode; accion?: ReactNode }
  /** Orden aplicado y cambio de orden (al pulsar un encabezado ordenable). */
  orden?: OrdenTabla | null
  alOrdenar?: (campo: string) => void
  /** Filas que se muestran atenuadas, como los registros desactivados. */
  filaAtenuada?: (fila: T) => boolean
  /** Pestañas unidas al borde superior de la tabla (p. ej., el estado de existencias). */
  pestanas?: ReactNode
  /** Franja dentro del marco, sobre los encabezados: total y filtros aplicados. */
  barra?: ReactNode
  /** Franja dentro del marco, bajo las filas: la paginación. */
  pie?: ReactNode
}

function valorAriaSort(columna: { orden?: string }, orden: OrdenTabla | null | undefined) {
  if (!columna.orden) return undefined
  if (orden?.campo !== columna.orden) return 'none'
  return orden.descendente ? 'descending' : 'ascending'
}

/** Tabla con marco propio. El encabezado se mantiene visible en carga, error y vacío. */
export function Tabla<T>({
  titulo,
  tituloVisible = true,
  columnas,
  filas,
  claveFila,
  cargando = false,
  error = null,
  alReintentar,
  vacio,
  orden,
  alOrdenar,
  filaAtenuada,
  pestanas,
  barra,
  pie,
}: PropsTabla<T>) {
  const idTitulo = useId()

  let estado: ReactNode = null
  if (cargando) {
    estado = <IndicadorCarga />
  } else if (error) {
    estado = (
      <Alerta
        tono="error"
        titulo={error}
        accion={alReintentar && <Boton onClick={alReintentar}>Reintentar</Boton>}
      />
    )
  } else if (filas.length === 0) {
    estado = <EstadoVacio titulo={vacio.titulo} descripcion={vacio.descripcion} accion={vacio.accion} />
  }

  const claseColumna = (columna: ColumnaTabla<T>) =>
    [columna.alineacion === 'fin' ? estilos.fin : null, columna.prioridad === 'secundaria' ? estilos.secundaria : null]
      .filter(Boolean)
      .join(' ') || undefined

  const encabezado = (columna: ColumnaTabla<T>) => {
    if (!columna.orden || !alOrdenar) return columna.encabezado
    const activa = orden?.campo === columna.orden
    const Icono = !activa ? ArrowUpDown : orden.descendente ? ArrowDown : ArrowUp
    return (
      <button
        type="button"
        className={[estilos.ordenar, activa ? estilos.ordenActivo : null].filter(Boolean).join(' ')}
        onClick={() => alOrdenar(columna.orden!)}
      >
        {columna.encabezado}
        <Icono aria-hidden="true" size={14} className={estilos.iconoOrden} />
      </button>
    )
  }

  return (
    <div className={estilos.bloque}>
      {pestanas}
      <div className={[estilos.marco, pestanas ? estilos.conPestanas : null].filter(Boolean).join(' ')}>
        {barra && <div className={estilos.barra}>{barra}</div>}
        <div className={estilos.contenedor} role="region" aria-labelledby={idTitulo} tabIndex={0}>
          <table className={estilos.tabla} aria-busy={cargando || undefined}>
            <caption id={idTitulo} className={tituloVisible ? estilos.titulo : 'solo-lectores'}>
              {titulo}
            </caption>
            <thead>
              <tr>
                {columnas.map((columna) => (
                  <th
                    key={columna.clave}
                    scope="col"
                    className={claseColumna(columna)}
                    aria-sort={alOrdenar ? valorAriaSort(columna, orden) : undefined}
                  >
                    {encabezado(columna)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {estado ? (
                <tr className={estilos.filaEstado}>
                  <td colSpan={columnas.length}>{estado}</td>
                </tr>
              ) : (
                filas.map((fila) => (
                  <tr key={claveFila(fila)} className={filaAtenuada?.(fila) ? estilos.atenuada : undefined}>
                    {columnas.map((columna) => (
                      // data-etiqueta: en pantallas estrechas cada fila es una ficha y la celda
                      // muestra el nombre de su columna (Tabla.module.css).
                      <td key={columna.clave} className={claseColumna(columna)} data-etiqueta={columna.encabezado}>
                        {columna.celda(fila)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {pie && <div className={estilos.pie}>{pie}</div>}
      </div>
    </div>
  )
}
