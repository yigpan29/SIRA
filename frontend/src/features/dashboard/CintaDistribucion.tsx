import { Link } from 'react-router'
import { PRESENTACION_ESTADO } from '../productos/presentacionEstado'
import type { PorcionEstado } from '../../types/dashboard'
import type { EstadoExistencias } from '../../types/inventario'
import estilos from './CintaDistribucion.module.css'

/** A qué listado lleva cada estado, con el filtro ya aplicado (`filtrosProductos`). */
const DESTINO: Record<EstadoExistencias, string> = {
  AGOTADO: '/productos?existencias=AGOTADO',
  REABASTECER: '/productos?existencias=REABASTECER',
  DISPONIBLE: '/productos?existencias=DISPONIBLE',
  INACTIVO: '/productos?estado=inactivos',
}

interface PropsCinta {
  /** Porciones tal como las envía el backend: cada producto activo en un solo estado. */
  distribucion: PorcionEstado[]
}

/**
 * Distribución de los productos activos por estado de existencias (RF-05).
 *
 * Es una **cinta medidora**, no un anillo: la pregunta que se hace al entrar no es «qué
 * porcentaje es cada estado», es «cuánto del almacén está en orden y cuánto no», y eso se
 * lee de un vistazo en una sola barra continua. Un anillo obligaría a comparar ángulos.
 *
 * Cada tramo es proporcional a su cantidad y lleva su cifra al lado, en la leyenda, con el
 * icono y el texto de su estado: la información no depende del color (PRD §11). Al pulsar
 * un tramo o su renglón se abre Productos con ese estado ya filtrado.
 *
 * Los valores no se calculan aquí: llegan contados por el backend con la misma regla que
 * los indicadores (RN-25).
 */
export function CintaDistribucion({ distribucion }: PropsCinta) {
  const total = distribucion.reduce((suma, porcion) => suma + porcion.cantidad, 0)

  if (total === 0) {
    return (
      <p className={estilos.vacio}>
        Todavía no hay productos activos en el catálogo. Registra el primero en{' '}
        <Link to="/productos">Productos</Link>.
      </p>
    )
  }

  const porcentaje = (cantidad: number) => (cantidad / total) * 100

  return (
    <div className={estilos.distribucion}>
      <div className={estilos.cinta} role="presentation">
        {distribucion
          .filter((porcion) => porcion.cantidad > 0)
          .map((porcion) => (
            <Link
              key={porcion.estado}
              to={DESTINO[porcion.estado]}
              className={estilos.tramo}
              data-estado={porcion.estado}
              style={{ flexGrow: porcion.cantidad }}
              title={`${PRESENTACION_ESTADO[porcion.estado].texto}: ${porcion.cantidad} de ${total}`}
              aria-label={`${PRESENTACION_ESTADO[porcion.estado].texto}: ${porcion.cantidad} de ${total} productos activos`}
            >
              {/* La cifra se escribe dentro cuando el tramo da de sí; si no, queda en la leyenda. */}
              <span className={estilos.cifraTramo}>{porcion.cantidad}</span>
            </Link>
          ))}
      </div>

      <ul className={estilos.leyenda}>
        {distribucion.map((porcion) => {
          const presentacion = PRESENTACION_ESTADO[porcion.estado]
          return (
            <li key={porcion.estado}>
              <Link to={DESTINO[porcion.estado]} className={estilos.renglon} data-estado={porcion.estado}>
                <span className={estilos.marca} aria-hidden="true">
                  {presentacion.icono}
                </span>
                <span className={estilos.etiqueta}>{presentacion.texto}</span>
                <span className={estilos.cantidad}>{porcion.cantidad}</span>
                <span className={estilos.proporcion}>
                  {porcentaje(porcion.cantidad).toFixed(0)} %
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
