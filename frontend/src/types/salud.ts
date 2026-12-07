// Refleja el esquema Pydantic `EstadoSalud` del backend (backend/app/schemas/salud.py).
export type EstadoComponente = 'ok' | 'error'

export interface EstadoSalud {
  estado: EstadoComponente
  base_datos: EstadoComponente
  revision_migracion: string | null
  archivos: EstadoComponente
}
