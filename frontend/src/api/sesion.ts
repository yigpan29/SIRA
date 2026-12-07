import type { CredencialesEntrada, SesionSalida } from '../types/sesion'
import { enviar, establecerTokenCsrf, obtenerJson } from './cliente'

/** POST /sesion (pública). Guarda el token CSRF de la nueva sesión. */
export async function iniciarSesion(identificador: string, contrasena: string): Promise<SesionSalida> {
  // El inicio de sesión no lleva token CSRF: se descarta cualquiera que quedara.
  establecerTokenCsrf(null)
  const cuerpo: CredencialesEntrada = { identificador, contrasena }
  const sesion = await enviar<SesionSalida>('POST', '/sesion', { cuerpo })
  establecerTokenCsrf(sesion.token_csrf)
  return sesion
}

/**
 * GET /sesion (privada): sesión actual. No guarda el token CSRF: lo hace ProveedorSesion solo
 * si la respuesta sigue siendo vigente, para que una respuesta obsoleta (p. ej. de antes de
 * cerrar sesión) no restaure el token de una sesión revocada.
 */
export function consultarSesion(senal?: AbortSignal): Promise<SesionSalida> {
  return obtenerJson<SesionSalida>('/sesion', { senal })
}

/** DELETE /sesion (privada, con `X-CSRF-Token`): revoca la sesión en el servidor. */
export async function cerrarSesion(): Promise<void> {
  await enviar('DELETE', '/sesion')
  establecerTokenCsrf(null)
}
