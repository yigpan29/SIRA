import { Link } from 'react-router'
import { aEscalado, conUnidad, formatearCantidad } from '../../lib/cantidades'
import { InsigniaExistencias } from '../productos/InsigniaEstado'
import type { AlertaExistencias } from '../../types/alertas'
import { DatoGrafico } from './DatoGrafico'
import { anchoDeBarra, MARCA } from './escalaReorden'
import estilos from './BarrasReorden.module.css'

interface PropsBarras {
  /** Productos con alerta vigente, ya ordenados por urgencia por el backend. */
  atencion: AlertaExistencias[]
}

/**
 * Existencias frente al punto de reorden de los productos que piden atención (RF-06) y,
 * a la vez, el listado desde el que se abre cada uno (RF-07).
 *
 * Es **un solo bloque a propósito**: el gráfico y el listado mostrarían los mismos
 * productos con los mismos números, y tenerlos dos veces en la misma pantalla solo daría
 * ocasión de que un día no coincidan. Cada renglón es el producto, su barra y sus cifras.
 *
 * La barra se lee como una varilla de medir: la línea de puntos es el punto de reorden del
 * producto y está siempre en el mismo sitio, así que de un vistazo se ve quién está más
 * lejos de llegar a ella. Lo que se compara entre renglones es la distancia al umbral
 * propio de cada producto, no las cantidades, que están en unidades distintas.
 *
 * El estado y el orden los decide el backend (`services/reorden`, `services/alertas`):
 * aquí no se compara ninguna existencia con ningún umbral (RN-25).
 */
export function BarrasReorden({ atencion }: PropsBarras) {
  return (
    <ul className={estilos.lista}>
      {atencion.map((alerta) => {
        const unidad = alerta.unidad_base.abreviatura
        const ancho = anchoDeBarra(alerta.existencias, alerta.punto_reorden)
        return (
          <li key={alerta.producto_id} className={estilos.fila}>
            <Link to={`/productos/${alerta.producto_id}`} className={estilos.producto}>
              <span className={estilos.nombre}>{alerta.nombre}</span>
              <span className={estilos.codigo}>{alerta.codigo_interno}</span>
            </Link>

            <DatoGrafico className={estilos.medida} texto={`${alerta.nombre}. Existencias: ${conUnidad(alerta.existencias, unidad)}. Punto de reorden: ${conUnidad(alerta.punto_reorden, unidad)}. Faltante: ${conUnidad(alerta.faltante, unidad)}.`}>
              <div
                className={estilos.carril}
                data-estado={alerta.estado}
                role="img"
                aria-label={`${alerta.nombre}: ${conUnidad(alerta.existencias, unidad)} de un punto de reorden de ${conUnidad(alerta.punto_reorden, unidad)}`}
              >
                <span className={estilos.barra} style={{ width: `${ancho}%` }} />
                {aEscalado(alerta.punto_reorden) > 0n && (
                  <span className={estilos.marca} style={{ left: `${MARCA}%` }} aria-hidden="true" />
                )}
              </div>
              <span className={estilos.cifras}>
                <span className={estilos.hay}>{formatearCantidad(alerta.existencias)}</span>
                <span className={estilos.de}>
                  {' '}
                  de {formatearCantidad(alerta.punto_reorden)} {unidad}
                </span>
              </span>
            </DatoGrafico>

            <span className={estilos.estado}>
              <InsigniaExistencias estado={alerta.estado} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}
