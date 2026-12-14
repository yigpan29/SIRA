import { Link } from 'react-router'
import { formatearImporte } from '../../lib/cantidades'
import { formatearFechaSola } from '../../lib/fechas'
import type { FacturaResumen } from '../../types/facturas'
import { anchoRelativo, maximoAbsoluto } from './escalaGraficos'
import estilos from './FacturasRecientes.module.css'

interface PropsFacturas {
  /** Las últimas facturas registradas, en el orden que las envía el backend (RF-04). */
  facturas: FacturaResumen[]
}

/**
 * Facturas recientes con la **columna de importes medida** (RF-04).
 *
 * Es la columna de totales de un albarán, con peso: bajo cada importe se dibuja una regla
 * proporcional al total, desde el margen derecho hacia dentro, a escala del mayor de los
 * importes listados. Así la pregunta «cuál fue la compra grande de estos días» se contesta
 * sin leer cinco cifras seguidas, y la lista sigue siendo una lista: nada se mueve de
 * sitio ni deja de poder leerse como número (PRD §11).
 *
 * La escala es la de estas filas, no la del histórico: son las últimas, no un total del
 * mes. Una factura cuyo total no se pudo leer no dibuja regla —no vale cero— y lo dice con
 * palabras (RF-26).
 */
export function FacturasRecientes({ facturas }: PropsFacturas) {
  const maximo = maximoAbsoluto(facturas.map((factura) => factura.total))

  return (
    <ul className={estilos.lista}>
      {facturas.map((factura) => {
        const ancho = anchoRelativo(factura.total, maximo)
        return (
          <li key={factura.id}>
            <Link to={`/facturas/${factura.id}`} className={estilos.registro}>
              <span className={estilos.principal}>
                {factura.numero_original ?? `Factura n.º ${factura.id}`}
              </span>
              <span className={estilos.secundario}>
                {factura.proveedor?.nombre_comercial ?? 'Sin proveedor'}
                {factura.fecha && ` · ${formatearFechaSola(factura.fecha)}`}
              </span>
              <span className={estilos.importe}>
                {factura.total ? (
                  formatearImporte(factura.total)
                ) : (
                  <span className={estilos.tenue}>No legible</span>
                )}
              </span>
              <span className={estilos.regla} aria-hidden="true">
                {factura.total && <span className={estilos.barra} style={{ width: `${ancho}%` }} />}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
