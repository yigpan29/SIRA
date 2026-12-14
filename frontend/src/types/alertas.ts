// Reflejo de `backend/app/schemas/alertas.py` (issue 08, RF-08). Si cambia el contrato,
// cambian los dos en el mismo PR (AGENTS §9).

import type { EstadoExistencias, TextoDecimal, UnidadMedida } from './inventario'

/** Agotado es crítico; en el punto de reorden o por debajo, advertencia (PRD §6.3). */
export type NivelAlerta = 'CRITICA' | 'ADVERTENCIA'

/**
 * Un producto que pide atención.
 *
 * No tiene identificador propio: una alerta no es un registro guardado, es el estado del
 * producto en el momento de la consulta, así que su identidad es `producto_id` (RN-23). El
 * estado y el nivel llegan calculados por el backend; aquí no se compara nada con el punto
 * de reorden (RN-25).
 */
export interface AlertaExistencias {
  producto_id: number
  codigo_interno: string
  nombre: string
  unidad_base: UnidadMedida
  existencias: TextoDecimal
  punto_reorden: TextoDecimal
  /** Cuánto falta para alcanzar el punto de reorden, en la unidad base. */
  faltante: TextoDecimal
  estado: EstadoExistencias
  nivel: NivelAlerta
}

/** Respuesta de `GET /alertas`: el contador de la campana y su lista. */
export interface Alertas {
  /** Todas las vigentes, aunque `alertas` venga recortada por el límite. */
  total: number
  criticas: number
  advertencias: number
  alertas: AlertaExistencias[]
}
