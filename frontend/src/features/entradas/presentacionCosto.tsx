import { formatearCantidad } from '../../lib/cantidades'
import type { TipoCosto, VariacionCosto } from '../../types/entradas'

/**
 * Cómo se presenta una variación de costo (RF-40, RF-32).
 *
 * Sin costo anterior —o con un anterior de cero— el porcentaje es **N/D**, nunca un 0 %
 * inventado (RN-13). Eso es lo que distingue a un producto que acaba de entrar al
 * catálogo de uno cuyo costo no se movió, y la interfaz tiene que decirlo con palabras.
 */

export const PRESENTACION_TIPO_COSTO: Record<TipoCosto, string> = {
  NORMAL: 'Costo normal',
  PROMOCIONAL: 'Promoción',
}

/** El porcentaje de la variación, o «N/D» cuando no hay con qué comparar (RN-13). */
export function textoPorcentaje(variacion: VariacionCosto): string {
  if (variacion.porcentaje === null) return 'N/D'
  return `${formatearCantidad(variacion.porcentaje, { conSigno: true })} %`
}
