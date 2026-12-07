import { RUTA_INICIO } from '../../routes/modulos'

export const RUTA_INICIAR_SESION = '/iniciar-sesion'

/**
 * A dónde ir después de iniciar sesión. Solo se acepta una ruta interna de la aplicación
 * (empieza por "/", no por "//" ni "/\", que el navegador trataría como otro dominio) y
 * distinta de la propia página de inicio de sesión; cualquier otra cosa lleva al inicio.
 */
export function destinoTrasSesion(desde: unknown): string {
  if (typeof desde !== 'string' || !desde.startsWith('/')) return RUTA_INICIO
  if (desde.startsWith('//') || desde.startsWith('/\\')) return RUTA_INICIO
  const ruta = desde.split(/[?#]/, 1)[0]
  if (ruta === RUTA_INICIAR_SESION || ruta.startsWith(`${RUTA_INICIAR_SESION}/`)) return RUTA_INICIO
  return desde
}

/** Lee `desde` del estado de navegación sin suponer su forma (puede venir de cualquier sitio). */
export function leerDesde(estadoNavegacion: unknown): unknown {
  if (typeof estadoNavegacion !== 'object' || estadoNavegacion === null) return undefined
  return (estadoNavegacion as Record<string, unknown>).desde
}
