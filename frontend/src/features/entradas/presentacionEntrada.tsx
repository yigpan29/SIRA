import {
  CircleCheck,
  CircleSlash,
  FilePlus2,
  FileSearch,
  LoaderCircle,
  PackagePlus,
  TriangleAlert,
  Undo2,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { TonoInsignia } from '../../components/ui/Insignia'
import type { EstadoEntrada, TipoCoincidencia } from '../../types/entradas'

/**
 * Cómo se nombran y se dibujan los estados de una entrada y las coincidencias con el
 * catálogo. Solo presentación: el estado lo decide el backend, el frontend no lo calcula.
 * Las insignias que usan estas tablas están en `InsigniasEntrada.tsx`.
 */

interface PresentacionEstado {
  texto: string
  tono: TonoInsignia
  icono: ReactNode
  /** Una línea que explica qué significa el estado, para la pantalla de revisión. */
  explicacion: string
}

export const PRESENTACION_ESTADO_ENTRADA: Record<EstadoEntrada, PresentacionEstado> = {
  BORRADOR: {
    texto: 'Sin procesar',
    tono: 'neutro',
    icono: <FilePlus2 />,
    explicacion: 'La factura está cargada y aún no se ha leído.',
  },
  PROCESANDO: {
    texto: 'Procesando',
    tono: 'info',
    icono: <LoaderCircle />,
    explicacion: 'Se está leyendo la factura.',
  },
  PENDIENTE_REVISION: {
    texto: 'Por revisar',
    tono: 'advertencia',
    icono: <FileSearch />,
    explicacion: 'Los datos están leídos y esperan tu revisión. Nada se ha registrado todavía.',
  },
  CONFIRMADA: {
    texto: 'Confirmada',
    tono: 'exito',
    icono: <CircleCheck />,
    explicacion: 'La entrada se registró y actualizó las existencias.',
  },
  CANCELADA: {
    texto: 'Cancelada',
    tono: 'neutro',
    icono: <CircleSlash />,
    explicacion: 'El borrador se descartó sin tocar el inventario.',
  },
  REVERTIDA: {
    texto: 'Revertida',
    tono: 'critico',
    icono: <Undo2 />,
    explicacion: 'La entrada se revirtió con un movimiento compensatorio.',
  },
}

/** Qué encontró el backend en el catálogo para lo que nombra la factura (RF-23). */
export const PRESENTACION_COINCIDENCIA: Record<
  TipoCoincidencia,
  { texto: string; tono: TonoInsignia; icono: ReactNode }
> = {
  EXACTA: { texto: 'Ya registrado', tono: 'exito', icono: <CircleCheck /> },
  AMBIGUA: { texto: 'Por revisar', tono: 'advertencia', icono: <TriangleAlert /> },
  NUEVO: { texto: 'Nuevo', tono: 'info', icono: <PackagePlus /> },
}
