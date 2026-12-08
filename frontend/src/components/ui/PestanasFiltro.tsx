import type { ReactNode } from 'react'
import estilos from './PestanasFiltro.module.css'

export interface OpcionPestana<V extends string> {
  valor: V
  etiqueta: string
  icono?: ReactNode
  /** Color del icono: el mismo tono que la insignia del estado. */
  tono?: 'neutro' | 'exito' | 'advertencia' | 'critico'
}

interface PropsPestanasFiltro<V extends string> {
  /** Nombre del grupo para lectores de pantalla ("Estado de existencias"). */
  etiqueta: string
  opciones: readonly OpcionPestana<V>[]
  valor: V
  alCambiar: (valor: V) => void
}

/**
 * Pestañas de archivador unidas al borde superior de la tabla: el filtro más usado del listado
 * queda a un clic y siempre a la vista. Cada pestaña es un botón con `aria-pressed`.
 */
export function PestanasFiltro<V extends string>({ etiqueta, opciones, valor, alCambiar }: PropsPestanasFiltro<V>) {
  return (
    <div className={estilos.pestanas} role="group" aria-label={etiqueta}>
      {opciones.map((opcion) => {
        const activa = opcion.valor === valor
        return (
          <button
            key={opcion.valor}
            type="button"
            className={[estilos.pestana, opcion.tono ? estilos[opcion.tono] : null].filter(Boolean).join(' ')}
            aria-pressed={activa}
            onClick={() => {
              if (!activa) alCambiar(opcion.valor)
            }}
          >
            {opcion.icono && <span className={estilos.icono}>{opcion.icono}</span>}
            {opcion.etiqueta}
          </button>
        )
      })}
    </div>
  )
}
