import { formatearCantidad, formatearImporte } from '../../lib/cantidades'
import type { EntradaDetalle } from '../../types/entradas'
import estilos from './EntradaManual.module.css'

export function TotalesEntradaManual({ totales }: { totales: EntradaDetalle['totales_manual'] }) {
  if (!totales) return null
  return (
    <dl className={estilos.totales} aria-label="Importes de la entrada" aria-live="polite">
      <div><dt>Subtotal</dt><dd>{totales.subtotal === null ? '—' : formatearImporte(totales.subtotal)}</dd></div>
      <div><dt>Impuesto ({formatearCantidad(totales.tasa_impuesto)} %)</dt><dd>{totales.impuesto === null ? '—' : formatearImporte(totales.impuesto)}</dd></div>
      <div className={estilos.total}><dt>Total</dt><dd>{totales.total === null ? '—' : formatearImporte(totales.total)}</dd></div>
    </dl>
  )
}
