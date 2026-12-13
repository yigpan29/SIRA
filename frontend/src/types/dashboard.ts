// Reflejo de `backend/app/schemas/dashboard.py` (issue 08, RF-03 a RF-07).

import type { AlertaExistencias } from './alertas'
import type { FacturaResumen } from './facturas'
import type { CostoHistorico, EstadoExistencias } from './inventario'

/**
 * Cifras generales del inventario (RF-03).
 *
 * `productos_activos` es la suma de disponibles, por reabastecer y agotados: cada producto
 * activo está en uno solo de los tres estados. Los inactivos se cuentan aparte y no entran
 * en los gráficos ni en las alertas.
 */
export interface IndicadoresInventario {
  productos_activos: number
  productos_disponibles: number
  productos_por_reabastecer: number
  productos_agotados: number
  productos_inactivos: number
  proveedores_activos: number
  /** Solo las confirmadas: un borrador todavía no registró nada (RF-03). */
  facturas_registradas: number
}

/** Una porción del gráfico de distribución de productos por estado (RF-05). */
export interface PorcionEstado {
  estado: EstadoExistencias
  cantidad: number
}

/**
 * Todo el dashboard en una respuesta, para que los indicadores, los gráficos y las listas
 * correspondan al mismo instante de la base de datos.
 *
 * `atencion` alimenta a la vez el gráfico comparativo de existencias frente al punto de
 * reorden (RF-06) y el listado de productos que requieren reabastecimiento (RF-07): son
 * los mismos productos y la pantalla los muestra una sola vez. Viene recortada;
 * `total_alertas` dice cuántos hay.
 */
export interface Dashboard {
  indicadores: IndicadoresInventario
  distribucion: PorcionEstado[]
  atencion: AlertaExistencias[]
  total_alertas: number
  criticas: number
  advertencias: number
  facturas_recientes: FacturaResumen[]
  variaciones_recientes: CostoHistorico[]
}
