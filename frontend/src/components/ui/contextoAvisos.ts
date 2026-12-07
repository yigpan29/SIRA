import { createContext, useContext } from 'react'

export type TonoAviso = 'exito' | 'error' | 'info'

export interface NuevoAviso {
  tono: TonoAviso
  mensaje: string
  detalle?: string
}

export interface ContextoAvisos {
  avisar: (aviso: NuevoAviso) => void
}

/** Los avisos de éxito e información se retiran solos; los errores esperan a la persona. */
export const DURACION_AVISO_MS = 5000

export const ContextoAvisosReact = createContext<ContextoAvisos | null>(null)

/** Muestra mensajes de confirmación o error: `avisar({ tono: 'exito', mensaje: 'Producto guardado' })`. */
export function useAvisos(): ContextoAvisos {
  const contexto = useContext(ContextoAvisosReact)
  if (!contexto) throw new Error('useAvisos debe usarse dentro de <ProveedorAvisos>.')
  return contexto
}
