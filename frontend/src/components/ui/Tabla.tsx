import { useId, type ReactNode } from 'react'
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
}

/** Tabla abierta, sin tarjeta. El encabezado se mantiene visible en carga, error y vacío. */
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

  const claseAlineacion = (columna: ColumnaTabla<T>) =>
    columna.alineacion === 'fin' ? estilos.fin : undefined

  return (
    <div className={estilos.contenedor} role="region" aria-labelledby={idTitulo} tabIndex={0}>
      <table className={estilos.tabla} aria-busy={cargando || undefined}>
        <caption id={idTitulo} className={tituloVisible ? estilos.titulo : 'solo-lectores'}>
          {titulo}
        </caption>
        <thead>
          <tr>
            {columnas.map((columna) => (
              <th key={columna.clave} scope="col" className={claseAlineacion(columna)}>
                {columna.encabezado}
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
              <tr key={claveFila(fila)}>
                {columnas.map((columna) => (
                  <td key={columna.clave} className={claseAlineacion(columna)}>
                    {columna.celda(fila)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
