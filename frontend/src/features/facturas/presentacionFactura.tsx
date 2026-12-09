import { CircleCheck, CircleSlash, Undo2 } from 'lucide-react'
import type { TonoInsignia } from '../../components/ui/Insignia'
import type { EstadoFactura } from '../../types/facturas'
import type { ReactNode } from 'react'

/**
 * Estados de una factura registrada. Solo presentación: el estado lo decide el backend.
 *
 * Una factura existe aquí porque su entrada se confirmó, se canceló o se revirtió; los
 * borradores viven en Entradas de inventario, que es donde se corrigen.
 */
export const PRESENTACION_ESTADO_FACTURA: Record<
  EstadoFactura,
  { texto: string; tono: TonoInsignia; icono: ReactNode; explicacion: string }
> = {
  CONFIRMADA: {
    texto: 'Confirmada',
    tono: 'exito',
    icono: <CircleCheck />,
    explicacion: 'La entrada se registró y sumó las existencias.',
  },
  CANCELADA: {
    texto: 'Cancelada',
    tono: 'neutro',
    icono: <CircleSlash />,
    explicacion: 'La entrada se descartó: este documento no movió inventario.',
  },
  REVERTIDA: {
    texto: 'Revertida',
    tono: 'critico',
    icono: <Undo2 />,
    explicacion: 'La entrada se revirtió con un movimiento compensatorio.',
  },
}
