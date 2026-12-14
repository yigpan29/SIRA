import { Link } from 'react-router'
import type { ColumnaTabla } from '../../components/ui/Tabla'
import { formatearImporte } from '../../lib/cantidades'
import { formatearFechaHora } from '../../lib/fechas'
import { InsigniaPromocion, InsigniaVariacion } from '../entradas/InsigniasEntrada'
import { textoDiferencia } from '../entradas/presentacionCosto'
import type { CostoHistorico } from '../../types/inventario'
import { OrigenCosto } from './OrigenCosto'
import estilos from './variaciones.module.css'

/**
 * Columnas de una variación de costo, compartidas por las dos pantallas que la muestran:
 * la ficha del producto (RF-43, issue 07) y el reporte de variaciones de costos (RF-47,
 * issue 08).
 *
 * Se escriben una sola vez a propósito. Las dos pantallas leen el mismo endpoint y tienen
 * que presentar la misma fila; con dos copias, un día el reporte diría del mismo costo algo
 * distinto de la ficha (AGENTS §5).
 *
 * Nada se calcula aquí: la variación, el porcentaje y el sentido los trae el backend
 * (RN-13), y una promoción se distingue por su tipo porque nunca sustituyó el costo
 * habitual (RN-14).
 */
export interface OpcionesColumnas {
  /**
   * Abreviatura de la unidad base para el encabezado del costo ("Costo por sco"). En el
   * reporte, donde cada fila es de un producto distinto, se omite y el encabezado dice
   * «Costo por unidad base».
   */
  unidadBase?: string
  /** Columna con el producto y enlace a su ficha: solo cuando las filas son de varios. */
  conProducto?: boolean
}

export function columnasVariacion({
  unidadBase,
  conProducto = false,
}: OpcionesColumnas = {}): ColumnaTabla<CostoHistorico>[] {
  const columnas: ColumnaTabla<CostoHistorico>[] = [
    {
      clave: 'fecha',
      encabezado: 'Fecha',
      celda: (c) => <span className={estilos.fecha}>{formatearFechaHora(c.fecha)}</span>,
    },
  ]

  if (conProducto) {
    columnas.push({
      clave: 'producto',
      encabezado: 'Producto',
      celda: (c) =>
        c.producto ? (
          <Link to={`/productos/${c.producto.id}`} className={estilos.producto}>
            <span className={estilos.nombre}>{c.producto.nombre}</span>
            <span className={estilos.codigo}>{c.producto.codigo_interno}</span>
          </Link>
        ) : (
          <span className={estilos.tenue}>Sin producto</span>
        ),
    })
  }

  columnas.push(
    {
      clave: 'proveedor',
      encabezado: 'Proveedor',
      celda: (c) =>
        c.proveedor ? (
          <>
            {c.proveedor.nombre_comercial}
            {!c.proveedor.activo && <span className={estilos.tenue}> (inactivo)</span>}
          </>
        ) : (
          <span className={estilos.tenue}>Sin proveedor</span>
        ),
    },
    {
      clave: 'origen',
      encabezado: 'Origen',
      prioridad: 'secundaria',
      celda: (c) => <OrigenCosto costo={c} />,
    },
    {
      clave: 'anterior',
      encabezado: 'Costo anterior',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (c) =>
        c.variacion.costo_anterior ? (
          <span className={estilos.cifra}>{formatearImporte(c.variacion.costo_anterior)}</span>
        ) : (
          <span className={estilos.tenue}>N/D</span>
        ),
    },
    {
      clave: 'nuevo',
      encabezado: unidadBase ? `Costo por ${unidadBase}` : 'Costo por unidad base',
      alineacion: 'fin',
      celda: (c) => (
        <div className={estilos.costo}>
          <span className={estilos.cifraFuerte}>{formatearImporte(c.variacion.costo_nuevo)}</span>
          {c.tipo === 'PROMOCIONAL' && <InsigniaPromocion />}
        </div>
      ),
    },
    {
      clave: 'variacion',
      encabezado: 'Variación',
      alineacion: 'fin',
      celda: (c) => {
        // Una promoción no se compara con el costo habitual: no lo sustituyó (RN-14).
        if (c.tipo === 'PROMOCIONAL') return <span className={estilos.tenue}>—</span>
        const diferencia = textoDiferencia(c.variacion)
        return (
          <div className={estilos.variacion}>
            {diferencia && (
              <span className={c.variacion.sentido === 'AUMENTO' ? estilos.sube : estilos.baja}>
                {diferencia}
              </span>
            )}
            <InsigniaVariacion variacion={c.variacion} />
          </div>
        )
      },
    },
  )

  return columnas
}
