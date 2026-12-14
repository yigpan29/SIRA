/*
 * Escala del gráfico de existencias frente al punto de reorden (RF-06).
 *
 * Vive aparte de `BarrasReorden` porque es aritmética, no un componente: así se prueba sola
 * y el módulo del componente solo exporta componentes.
 */

import { aEscalado } from '../../lib/cantidades'

/**
 * Dónde queda la marca del punto de reorden dentro del carril, en porcentaje. Fija para
 * todos los renglones: lo que se compara entre productos es la distancia a su propio
 * umbral, no cantidades de cosas distintas (no se comparan sacos con varillas).
 */
export const MARCA = 70

/**
 * Qué parte del carril ocupan las existencias de un producto.
 *
 * Se calcula con enteros escalados (`BigInt`), nunca con coma flotante, como el resto de
 * las cantidades del sistema (RN-18). El resultado es solo la longitud de una barra, pero
 * las cifras que la acompañan son las del backend y tienen que cuadrar con ella.
 *
 * Sin punto de reorden (0) no hay umbral que dibujar: la barra está llena si hay algo y
 * vacía si no hay nada.
 */
export function anchoDeBarra(existencias: string, puntoReorden: string): number {
  const punto = aEscalado(puntoReorden)
  const hay = aEscalado(existencias)
  if (punto <= 0n) return hay > 0n ? 100 : 0
  // Con un décimo de punto porcentual basta para dibujar; se calcula en enteros y se
  // divide al final, ya fuera del dominio de las cantidades.
  const milesimas = (hay * BigInt(MARCA) * 1000n) / punto
  return Math.min(Number(milesimas) / 1000, 100)
}
