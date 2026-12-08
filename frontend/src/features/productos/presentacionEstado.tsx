import { CircleCheck, CircleSlash, PackageX, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import type { TonoInsignia } from '../../components/ui/Insignia'
import type { EstadoExistencias } from '../../types/inventario'

/**
 * Presentación del estado que calcula el backend (`services/reorden`). Aquí solo se traduce
 * a texto, icono y tono: el frontend no compara existencias con el punto de reorden (RN-25).
 * El estado nunca depende solo del color (PRD §11).
 */
export const PRESENTACION_ESTADO: Record<EstadoExistencias, { texto: string; tono: TonoInsignia; icono: ReactNode }> = {
  AGOTADO: { texto: 'Agotado', tono: 'critico', icono: <PackageX /> },
  REABASTECER: { texto: 'Por reabastecer', tono: 'advertencia', icono: <TriangleAlert /> },
  DISPONIBLE: { texto: 'Disponible', tono: 'exito', icono: <CircleCheck /> },
  INACTIVO: { texto: 'Inactivo', tono: 'neutro', icono: <CircleSlash /> },
}

export const OPCIONES_ESTADO_EXISTENCIAS = (Object.keys(PRESENTACION_ESTADO) as EstadoExistencias[]).map(
  (estado) => ({ valor: estado, etiqueta: PRESENTACION_ESTADO[estado].texto }),
)
