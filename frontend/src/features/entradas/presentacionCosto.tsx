import { formatearCantidad, formatearImporte } from '../../lib/cantidades'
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

/**
 * La diferencia monetaria con su signo ("+$2.00", "-$2.00"), o `null` cuando no hay una
 * variación que anunciar: sin costo anterior con el que comparar, o costo que no se movió.
 * En esos dos casos la insignia ya dice lo que pasó («Primer costo», «Sin cambio») y una
 * cifra de 0 solo añadiría ruido.
 */
export function textoDiferencia(variacion: VariacionCosto): string | null {
  const { diferencia, sentido } = variacion
  // Que el costo no se moviera lo decide el backend (`sentido`), no una comparación con
  // cero escrita aquí: la regla vive en un solo sitio (AGENTS §5).
  if (diferencia === null || sentido === 'IGUAL') return null
  return `${diferencia.startsWith('-') ? '' : '+'}${formatearImporte(diferencia)}`
}

/**
 * Lo más corto que dice cuánto se movió el costo, para la marca de una fila: el
 * porcentaje, y cuando no se puede calcular —costo anterior cero, RN-13— el dinero.
 */
export function textoVariacionCompacta(variacion: VariacionCosto): string {
  if (variacion.porcentaje !== null) return textoPorcentaje(variacion)
  return textoDiferencia(variacion) ?? 'N/D'
}
