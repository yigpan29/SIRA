/**
 * Alerta de existencias vigente (PRD §6.3: crítica = agotado, advertencia = por reabastecer).
 *
 * PROVISIONAL: el contrato definitivo lo fija el esquema Pydantic de `GET /alertas`
 * (RF-08, issue 08). Cuando exista, este tipo debe reflejarlo (AGENTS §9).
 */
export interface AlertaExistencias {
  id: number | string
  /** Producto afectado, p. ej. "Cemento gris 42,5 kg". */
  titulo: string
  /** Detalle legible, p. ej. "15 und de 20 und de punto de reorden". */
  detalle?: string
  nivel: 'critica' | 'advertencia'
  /** Ruta interna al detalle del producto. */
  enlace?: string
}
