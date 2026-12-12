import { aEscalado, restar } from './cantidades'

/**
 * Tolerancia de la conciliación, la misma que aplica el backend
 * (`TOLERANCIA_CONCILIACION` en `services/entradas.py`): cinco centavos absorben el
 * redondeo de los importes impresos sin dejar pasar un descuadre real.
 */
const TOLERANCIA = aEscalado('0.05')

export interface Conciliacion {
  /** Subtotal menos la suma de las líneas, tal cual, para mostrarlo. */
  diferencia: string
  /** Si la suma cuadra con alguna de las dos formas de presentar el descuento. */
  cuadra: boolean
}

/**
 * Coteja la suma de las líneas con el subtotal de la factura, con la misma regla que el
 * backend usa para decidir si avisa (`_avisos_de_conciliacion`).
 *
 * Se concilia contra el **subtotal**, no contra el total: el total lleva impuestos, que
 * no están en las líneas. Y se acepta cuadrar con el subtotal **o** con el subtotal menos
 * el descuento, porque hay facturas que listan el subtotal antes de descontar y ya traen
 * el descuento aplicado en cada línea; comparar solo contra el subtotal pintaba esas
 * facturas en rojo por el importe exacto del descuento.
 */
export function conciliarLineas(
  subtotal: string | null,
  descuento: string | null,
  sumaLineas: string | null,
): Conciliacion | null {
  if (!subtotal || !sumaLineas) return null
  const diferencia = restar(subtotal, sumaLineas)
  const referencias = [diferencia]
  if (descuento) referencias.push(restar(diferencia, descuento))
  return {
    diferencia,
    cuadra: referencias.some((valor) => (aEscalado(valor) < 0n ? -aEscalado(valor) : aEscalado(valor)) <= TOLERANCIA),
  }
}
