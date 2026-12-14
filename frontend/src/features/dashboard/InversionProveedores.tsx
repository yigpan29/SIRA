import { Link } from 'react-router'
import { formatearImporte } from '../../lib/cantidades'
import type { InversionProveedor } from '../../types/dashboard'
import { DatoGrafico } from './DatoGrafico'
import { anchoRelativo, maximoAbsoluto } from './escalaGraficos'
import estilos from './InversionProveedores.module.css'

/**
 * Cuánto se le compró a cada proveedor (RF-04): la suma de sus facturas confirmadas.
 *
 * Las barras se miden contra el proveedor que más suma de los mostrados, que es la
 * comparación que interesa —quién pesa más en la compra—, y el importe acompaña siempre a
 * la barra: el gráfico no es la única forma de leer el dato (PRD §11). Las cifras llegan
 * calculadas del backend; aquí no se suma ningún importe.
 */
export function InversionProveedores({ inversion }: { inversion: InversionProveedor[] }) {
  const maximo = maximoAbsoluto(inversion.map((fila) => fila.total))
  return (
    <ul className={estilos.lista}>
      {inversion.map((fila) => (
        <li key={fila.proveedor_id}>
          <DatoGrafico
            className={estilos.fila}
            texto={`${fila.nombre_comercial}: ${formatearImporte(fila.total)} en facturas confirmadas.`}
          >
            <Link to={`/facturas?proveedor_id=${fila.proveedor_id}`} className={estilos.nombre}>
              {fila.nombre_comercial}
            </Link>
            <span
              className={estilos.carril}
              role="img"
              aria-label={`${fila.nombre_comercial}: ${formatearImporte(fila.total)}`}
            >
              <span className={estilos.barra} style={{ width: `${anchoRelativo(fila.total, maximo)}%` }} />
            </span>
            <strong className={estilos.importe}>{formatearImporte(fila.total)}</strong>
          </DatoGrafico>
        </li>
      ))}
    </ul>
  )
}
