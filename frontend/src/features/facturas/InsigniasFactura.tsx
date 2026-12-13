import { Insignia } from '../../components/ui/Insignia'
import type { EstadoFactura } from '../../types/facturas'
import { PRESENTACION_ESTADO_FACTURA } from './presentacionFactura'

/** Estado de una factura registrada. Texto e icono, nunca solo color (PRD §11). */
export function InsigniaEstadoFactura({ estado }: { estado: EstadoFactura }) {
  const { texto, tono, icono } = PRESENTACION_ESTADO_FACTURA[estado]
  return (
    <Insignia tono={tono} icono={icono}>
      {texto}
    </Insignia>
  )
}
