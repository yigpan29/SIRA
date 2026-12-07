import { afterEach, describe, expect, it, vi } from 'vitest'
import { respuestaJson } from '../test/simularSalud'
import { cabecerasDe, respuestaSinSesion, simularApi } from '../test/simularApi'
import { alSesionNoValida, enviar, ErrorApi, establecerTokenCsrf, obtenerJson, obtenerTokenCsrf } from './cliente'

/** Captura el error rechazado por una promesa. */
async function errorDe(promesa: Promise<unknown>): Promise<ErrorApi> {
  try {
    await promesa
  } catch (error) {
    if (error instanceof ErrorApi) return error
    throw error
  }
  throw new Error('La promesa no se rechazó.')
}

describe('cliente HTTP: token CSRF', () => {
  it('envía X-CSRF-Token en DELETE con el token guardado', async () => {
    const fetch = simularApi({ 'DELETE /api/v1/recurso': () => new Response(null, { status: 204 }) })
    establecerTokenCsrf('token-123')
    await expect(enviar('DELETE', '/recurso')).resolves.toBeUndefined()
    const [url, opciones] = fetch.mock.calls[0]
    expect(url).toBe('/api/v1/recurso')
    expect(opciones?.method).toBe('DELETE')
    expect(cabecerasDe(opciones)['x-csrf-token']).toBe('token-123')
  })

  it.each(['POST', 'PUT', 'PATCH'] as const)('envía X-CSRF-Token y el cuerpo JSON en %s', async (metodo) => {
    const fetch = simularApi({ [`${metodo} /api/v1/recurso`]: () => respuestaJson({ ok: true }) })
    establecerTokenCsrf('token-123')
    await expect(enviar(metodo, '/recurso', { cuerpo: { nombre: 'Cemento' } })).resolves.toEqual({ ok: true })
    const opciones = fetch.mock.calls[0][1]
    expect(cabecerasDe(opciones)['x-csrf-token']).toBe('token-123')
    expect(cabecerasDe(opciones)['content-type']).toBe('application/json')
    expect(opciones?.body).toBe(JSON.stringify({ nombre: 'Cemento' }))
  })

  it('nunca envía X-CSRF-Token en GET, aunque haya token', async () => {
    const fetch = simularApi({ 'GET /api/v1/recurso': () => respuestaJson({ ok: true }) })
    establecerTokenCsrf('token-123')
    await obtenerJson('/recurso')
    const opciones = fetch.mock.calls[0][1]
    expect(opciones?.method).toBe('GET')
    expect(cabecerasDe(opciones)).not.toHaveProperty('x-csrf-token')
  })

  it('sin token guardado no inventa la cabecera', async () => {
    const fetch = simularApi({ 'DELETE /api/v1/recurso': () => new Response(null, { status: 204 }) })
    await enviar('DELETE', '/recurso')
    expect(cabecerasDe(fetch.mock.calls[0][1])).not.toHaveProperty('x-csrf-token')
  })

  it('usa credentials same-origin en todas las peticiones (la cookie es HttpOnly)', async () => {
    const fetch = simularApi({ 'POST /api/v1/recurso': () => respuestaJson({}) })
    await obtenerJson('/salud')
    await enviar('POST', '/recurso', { cuerpo: {} })
    expect(fetch.mock.calls.map(([, opciones]) => opciones?.credentials)).toEqual(['same-origin', 'same-origin'])
  })
})

describe('cliente HTTP: errores del contrato', () => {
  it('expone el detail y los errores por campo de un 422', async () => {
    simularApi({
      'POST /api/v1/recurso': () =>
        respuestaJson(
          {
            detail: 'Revisa los datos enviados.',
            errores: [{ campo: 'identificador', mensaje: 'Ingresa tu usuario.' }, { campo: 3 }],
          },
          422,
        ),
    })
    const error = await errorDe(enviar('POST', '/recurso', { cuerpo: {} }))
    expect(error.estadoHttp).toBe(422)
    expect(error.message).toBe('Revisa los datos enviados.')
    expect(error.detalle).toBe('Revisa los datos enviados.')
    // Los elementos que no cumplen el contrato se descartan.
    expect(error.errores).toEqual([{ campo: 'identificador', mensaje: 'Ingresa tu usuario.' }])
  })

  it('lee Retry-After (segundos) en un 429', async () => {
    simularApi({
      'POST /api/v1/sesion': () =>
        new Response(JSON.stringify({ detail: 'Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '900' },
        }),
    })
    const error = await errorDe(enviar('POST', '/sesion', { cuerpo: {} }))
    expect(error.estadoHttp).toBe(429)
    expect(error.reintentarEnSegundos).toBe(900)
    expect(error.message).toBe('Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.')
  })

  it('sin cuerpo JSON usa un mensaje genérico en español', async () => {
    simularApi({ 'GET /api/v1/recurso': () => new Response('<html>fallo</html>', { status: 500 }) })
    const error = await errorDe(obtenerJson('/recurso'))
    expect(error.estadoHttp).toBe(500)
    expect(error.detalle).toBeNull()
    expect(error.message).toBe('El servidor respondió con un error (500).')
  })

  it('sin red lanza ErrorApi sin código HTTP', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    const error = await errorDe(enviar('DELETE', '/sesion'))
    expect(error.estadoHttp).toBeNull()
    expect(error.message).toBe('No se pudo conectar con el servidor.')
  })
})

describe('cliente HTTP: sesión no válida', () => {
  let anular: (() => void) | null = null
  afterEach(() => {
    anular?.()
    anular = null
  })

  it('un 401 de un endpoint privado avisa a la sesión y descarta el token', async () => {
    simularApi({ 'GET /api/v1/productos': respuestaSinSesion })
    const oyente = vi.fn()
    anular = alSesionNoValida(oyente)
    establecerTokenCsrf('token-123')
    const error = await errorDe(obtenerJson('/productos'))
    expect(error.estadoHttp).toBe(401)
    expect(error.message).toBe('Tu sesión no es válida o expiró. Inicia sesión de nuevo.')
    expect(oyente).toHaveBeenCalledOnce()
    expect(obtenerTokenCsrf()).toBeNull()
  })

  it('un 401 de POST /sesion (credenciales incorrectas) no es una expiración', async () => {
    simularApi({ 'POST /api/v1/sesion': () => respuestaJson({ detail: 'Usuario o contraseña incorrectos.' }, 401) })
    const oyente = vi.fn()
    anular = alSesionNoValida(oyente)
    const error = await errorDe(enviar('POST', '/sesion', { cuerpo: {} }))
    expect(error.message).toBe('Usuario o contraseña incorrectos.')
    expect(oyente).not.toHaveBeenCalled()
  })

  it('un 401 de /salud (pública) no avisa a la sesión', async () => {
    simularApi({ 'GET /api/v1/salud': () => respuestaJson({ detail: 'No autorizado.' }, 401) })
    const oyente = vi.fn()
    anular = alSesionNoValida(oyente)
    await errorDe(obtenerJson('/salud'))
    expect(oyente).not.toHaveBeenCalled()
  })

  it('anular el registro deja de avisar', async () => {
    simularApi({ 'GET /api/v1/productos': respuestaSinSesion })
    const oyente = vi.fn()
    alSesionNoValida(oyente)()
    await errorDe(obtenerJson('/productos'))
    expect(oyente).not.toHaveBeenCalled()
  })
})

describe('cliente HTTP: 401 de una petición obsoleta', () => {
  it('si la sesión cambió mientras la petición estaba en curso, su 401 no borra el token nuevo ni avisa', async () => {
    const pendientes: Array<(respuesta: Response) => void> = []
    simularApi({ 'GET /api/v1/productos': () => new Promise<Response>((resolver) => pendientes.push(resolver)) })
    const oyente = vi.fn()
    const anular = alSesionNoValida(oyente)
    try {
      // Sale sin sesión; antes de la respuesta se inicia sesión y hay un token nuevo.
      const pendiente = errorDe(obtenerJson('/productos'))
      establecerTokenCsrf('token-nuevo')
      expect(pendientes).toHaveLength(1)
      pendientes[0](respuestaSinSesion())
      expect((await pendiente).estadoHttp).toBe(401)
      expect(oyente).not.toHaveBeenCalled()
      expect(obtenerTokenCsrf()).toBe('token-nuevo')
    } finally {
      anular()
    }
  })
})
