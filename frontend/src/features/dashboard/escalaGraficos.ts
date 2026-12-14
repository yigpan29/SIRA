/*
 * Escalas de los dos gráficos de los registros recientes del dashboard (RF-04).
 *
 * Vive aparte de los componentes porque es aritmética, no interfaz: así se prueba sola y
 * cada módulo de componente solo exporta componentes.
 *
 * Todo se calcula con enteros escalados (`BigInt`), nunca con coma flotante, igual que el
 * resto de los importes y cantidades del sistema (RN-18). Lo único que sale de aquí es la
 * longitud de una barra: las cifras que la acompañan son siempre las del backend.
 */

import { aEscalado } from '../../lib/cantidades'

/**
 * El mayor valor absoluto de una serie, que es lo que fija la escala del gráfico. Los
 * valores que el backend no pudo calcular llegan en `null` (un total no legible, un
 * porcentaje sin costo anterior) y no participan: no valen cero (RN-13).
 */
export function maximoAbsoluto(valores: (string | null | undefined)[]): bigint {
  let maximo = 0n
  for (const valor of valores) {
    if (valor === null || valor === undefined) continue
    const escalado = aEscalado(valor)
    const absoluto = escalado < 0n ? -escalado : escalado
    if (absoluto > maximo) maximo = absoluto
  }
  return maximo
}

/**
 * Qué parte de la escala ocupa un valor, en porcentaje de 0 a 100. Sin escala —toda la
 * serie en `null` o en cero— no hay nada que comparar y la barra no se dibuja.
 */
export function anchoRelativo(valor: string | null | undefined, maximo: bigint): number {
  if (valor === null || valor === undefined || maximo <= 0n) return 0
  const escalado = aEscalado(valor)
  const absoluto = escalado < 0n ? -escalado : escalado
  // Con un décimo de punto porcentual basta para dibujar; se divide al final, ya fuera
  // del dominio de los importes.
  const milesimas = (absoluto * 100n * 1000n) / maximo
  return Math.min(Number(milesimas) / 1000, 100)
}
