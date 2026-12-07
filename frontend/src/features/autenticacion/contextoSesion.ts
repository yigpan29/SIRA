import { createContext, useContext } from 'react'
import type { SesionSalida } from '../../types/sesion'

/** Por qué no hay sesión: expiró o se revocó (`expirada`), la persona la cerró (`cerrada`) o nunca la hubo. */
export type MotivoSinSesion = 'expirada' | 'cerrada' | null

export type EstadoSesion =
  | { fase: 'verificando' }
  | { fase: 'autenticada'; sesion: SesionSalida }
  | { fase: 'anonima'; motivo: MotivoSinSesion }
  /** No se pudo comprobar la sesión (sin conexión o error 5xx): no se inventa ni se descarta. */
  | { fase: 'error'; mensaje: string }

export interface ContextoSesion {
  estado: EstadoSesion
  /** Inicia sesión. Si falla, rechaza con `ErrorApi` y el estado no cambia. */
  iniciar: (identificador: string, contrasena: string) => Promise<void>
  /** Cierra sesión en el servidor. Si falla (red, 403, 5xx), rechaza con `ErrorApi` y la sesión sigue. */
  cerrar: () => Promise<void>
  /** Repite la verificación de la sesión tras un error. */
  reintentar: () => void
}

export const ContextoSesionReact = createContext<ContextoSesion | null>(null)

export function useSesion(): ContextoSesion {
  const contexto = useContext(ContextoSesionReact)
  if (!contexto) throw new Error('useSesion debe usarse dentro de <ProveedorSesion>.')
  return contexto
}
