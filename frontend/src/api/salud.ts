import type { EstadoSalud } from '../types/salud'
import { obtenerJson } from './cliente'

/** Estado de conexión backend ↔ PostgreSQL y volumen de archivos. */
export function consultarSalud(senal?: AbortSignal): Promise<EstadoSalud> {
  // 503 trae el detalle de qué componente falla, así que también se interpreta.
  return obtenerJson<EstadoSalud>('/salud', { aceptarEstados: [503], senal })
}
