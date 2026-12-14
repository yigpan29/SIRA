import { useState } from 'react'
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

/** Dona interactiva de los estados calculados por backend (RF-05, RN-25). */
export function CintaDistribucion({ distribucion }: PropsCinta) {
  const [seleccion, seleccionar] = useState<string | null>(null)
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
      <div className={estilos.anillo}>
        <svg viewBox="0 0 240 240" aria-label="Distribución del inventario">
          <circle cx="120" cy="120" r="90" fill="none" stroke="var(--linea-suave)" strokeWidth="26" />
          {distribucion.map((porcion, indice) => {
            const proporcion = porcentaje(porcion.cantidad)
            const anterior = distribucion.slice(0, indice).reduce((suma, p) => suma + porcentaje(p.cantidad), 0)
            if (!porcion.cantidad) return null
            const texto = `${PRESENTACION_ESTADO[porcion.estado].texto}: ${porcion.cantidad} de ${total} (${proporcion.toFixed(0)} %)`
            return (
              <Link key={porcion.estado} to={DESTINO[porcion.estado]} aria-label={texto}
                onMouseEnter={() => seleccionar(porcion.estado)} onMouseLeave={() => seleccionar(null)}
                onFocus={() => seleccionar(porcion.estado)} onBlur={() => seleccionar(null)}>
                <circle cx="120" cy="120" r="90" pathLength="100" fill="none"
                  strokeWidth={seleccion === porcion.estado ? 32 : 26}
                  className={estilos.segmento} data-estado={porcion.estado}
                  strokeDasharray={`${proporcion} ${100 - proporcion}`} strokeDashoffset={-anterior}
                  transform="rotate(-90 120 120)">
                  <title>{texto}</title>
                </circle>
              </Link>
            )
          })}
          <text x="120" y="117" className={estilos.total} textAnchor="middle">
            {seleccion ? distribucion.find(p => p.estado === seleccion)?.cantidad : total}
          </text>
          <text x="120" y="140" textAnchor="middle" className={estilos.subtitulo}>
            {seleccion ? PRESENTACION_ESTADO[seleccion as EstadoExistencias].texto : 'Productos activos'}
          </text>
        </svg>
      </div>

      <ul className={estilos.leyenda}>
        {distribucion.map((porcion) => {
          const presentacion = PRESENTACION_ESTADO[porcion.estado]
          return (
            <li key={porcion.estado}>
              <Link to={DESTINO[porcion.estado]} className={estilos.renglon} data-estado={porcion.estado}
                onMouseEnter={() => seleccionar(porcion.estado)} onMouseLeave={() => seleccionar(null)}
                onFocus={() => seleccionar(porcion.estado)} onBlur={() => seleccionar(null)}>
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
