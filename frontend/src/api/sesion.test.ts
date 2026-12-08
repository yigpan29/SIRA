import { describe, expect, it } from 'vitest'
import { respuestaJson } from '../test/simularSalud'
import { cabecerasDe, SESION_VALIDA, simularApi } from '../test/simularApi'
import { establecerTokenCsrf, obtenerTokenCsrf } from './cliente'
import { cerrarSesion, consultarSesion, iniciarSesion } from './sesion'

describe('API de sesión', () => {
  it('iniciarSesion envía las credenciales sin token CSRF y guarda el de la nueva sesión', async () => {
    const fetch = simularApi()
    establecerTokenCsrf('token-viejo')
    await expect(iniciarSesion('admin', ' clave con espacios ')).resolves.toEqual(SESION_VALIDA)
    const [url, opciones] = fetch.mock.calls[0]
    expect(url).toBe('/api/v1/sesion')
    expect(opciones?.method).toBe('POST')
    expect(JSON.parse(String(opciones?.body))).toEqual({ identificador: 'admin', contrasena: ' clave con espacios ' })
    expect(cabecerasDe(opciones)).not.toHaveProperty('x-csrf-token')
    expect(obtenerTokenCsrf()).toBe(SESION_VALIDA.token_csrf)
  })

  it('consultarSesion devuelve la sesión sin guardar el token (lo decide ProveedorSesion)', async () => {
    const fetch = simularApi()
    await expect(consultarSesion()).resolves.toEqual(SESION_VALIDA)
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/sesion')
    expect(fetch.mock.calls[0][1]?.method).toBe('GET')
    expect(obtenerTokenCsrf()).toBeNull()
  })

  it('cerrarSesion envía DELETE con el token CSRF y después lo borra', async () => {
    const fetch = simularApi()
    establecerTokenCsrf(SESION_VALIDA.token_csrf)
    await cerrarSesion()
    const opciones = fetch.mock.calls[0][1]
    expect(opciones?.method).toBe('DELETE')
    expect(cabecerasDe(opciones)['x-csrf-token']).toBe(SESION_VALIDA.token_csrf)
    expect(obtenerTokenCsrf()).toBeNull()
  })

  it('si cerrarSesion falla (403), conserva el token: la sesión sigue abierta', async () => {
    simularApi({
      'DELETE /api/v1/sesion': () =>
        respuestaJson({ detail: 'La solicitud no se pudo verificar. Recarga la página e inténtalo de nuevo.' }, 403),
    })
    establecerTokenCsrf(SESION_VALIDA.token_csrf)
    await expect(cerrarSesion()).rejects.toThrow('La solicitud no se pudo verificar.')
    expect(obtenerTokenCsrf()).toBe(SESION_VALIDA.token_csrf)
  })
})
