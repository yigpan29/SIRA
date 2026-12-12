import type { EntradaDetalle, LineaEntrada } from '../../types/entradas'

/**
 * En qué punto de la revisión está cada línea.
 *
 * `PENDIENTE` no se deduce aquí: una línea está pendiente si el backend emitió algún
 * requisito para ella. La regla de qué falta para poder confirmar vive en
 * `services/confirmacion.requisitos(...)` y se consume, no se reimplementa (AGENTS §5).
 */
export type EstadoLinea = 'EXCLUIDA' | 'PENDIENTE' | 'LISTA'

export interface ResumenLineas {
  total: number
  listas: number
  pendientes: number
  excluidas: number
}

/** Filtro de la tabla. `TODAS` no esconde nada. */
export type FiltroLineas = 'TODAS' | EstadoLinea

export function estadosDeLineas(entrada: EntradaDetalle): Map<number, EstadoLinea> {
  const conRequisito = new Set(
    entrada.requisitos
      .map((requisito) => requisito.linea_id)
      .filter((id): id is number => id !== null),
  )
  return new Map(
    entrada.lineas.map((linea) => [
      linea.id,
      !linea.incluido ? 'EXCLUIDA' : conRequisito.has(linea.id) ? 'PENDIENTE' : 'LISTA',
    ]),
  )
}

export function resumirLineas(estados: Map<number, EstadoLinea>): ResumenLineas {
  const valores = [...estados.values()]
  return {
    total: valores.length,
    listas: valores.filter((estado) => estado === 'LISTA').length,
    pendientes: valores.filter((estado) => estado === 'PENDIENTE').length,
    excluidas: valores.filter((estado) => estado === 'EXCLUIDA').length,
  }
}

/** Qué se ve en la fila: lo que la línea es, no lo que le falta. */
export function asociacionDeLinea(linea: LineaEntrada): 'CATALOGO' | 'NUEVO' | 'SIN_ASOCIAR' {
  if (linea.producto) return 'CATALOGO'
  if (linea.producto_nuevo) return 'NUEVO'
  return 'SIN_ASOCIAR'
}
