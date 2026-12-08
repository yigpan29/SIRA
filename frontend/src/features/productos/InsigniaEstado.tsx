import { CircleCheck, CircleMinus } from 'lucide-react'
import { Insignia } from '../../components/ui/Insignia'
import type { EstadoExistencias } from '../../types/inventario'
import { PRESENTACION_ESTADO } from './presentacionEstado'

/** Estado de existencias calculado por el backend, con texto e icono (no solo color). */
export function InsigniaExistencias({ estado }: { estado: EstadoExistencias }) {
  const { texto, tono, icono } = PRESENTACION_ESTADO[estado]
  return (
    <Insignia tono={tono} icono={icono}>
      {texto}
    </Insignia>
  )
}

/** Estado del registro (producto o proveedor): activo o desactivado (RN-08). */
export function InsigniaActivo({ activo }: { activo: boolean }) {
  return activo ? (
    <Insignia tono="info" icono={<CircleCheck />}>
      Activo
    </Insignia>
  ) : (
    <Insignia tono="neutro" icono={<CircleMinus />}>
      Inactivo
    </Insignia>
  )
}
