import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { obtenerJson, obtenerTokenCsrf } from '../../api/cliente'
import { respuestaJson } from '../../test/simularSalud'
import { respuestaSinSesion, SESION_VALIDA, simularApi, simularSinSesion } from '../../test/simularApi'
import { useSesion } from './contextoSesion'
import { ProveedorSesion } from './ProveedorSesion'

/** Muestra el estado del proveedor para poder comprobarlo. */
function EstadoVisible() {
  const { estado, reintentar } = useSesion()
  return (
    <div>
      <p data-testid="fase">{estado.fase}</p>
      {estado.fase === 'autenticada' && <p data-testid="identificador">{estado.sesion.identificador}</p>}
      {estado.fase === 'anonima' && <p data-testid="motivo">{String(estado.motivo)}</p>}
      {estado.fase === 'error' && (
        <>
          <p data-testid="mensaje">{estado.mensaje}</p>
          <button type="button" onClick={reintentar}>
            Reintentar
          </button>
        </>
      )}
    </div>
  )
}

function renderizar() {
  return render(
    <ProveedorSesion>
      <EstadoVisible />
    </ProveedorSesion>,
  )
}

function fase() {
  return screen.getByTestId('fase').textContent
}

/** Simula que la persona vuelve a la ventana. */
function recuperarFoco() {
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
}

function llamadasGetSesion(fetch: ReturnType<typeof simularApi>) {
  return fetch.mock.calls.filter(([url, opciones]) => url === '/api/v1/sesion' && opciones?.method === 'GET')
}

describe('ProveedorSesion', () => {
  it('empieza verificando y con GET /sesion → 200 pasa a autenticada y guarda el token CSRF', async () => {
    simularApi()
    renderizar()
    expect(fase()).toBe('verificando')
    await waitFor(() => expect(fase()).toBe('autenticada'))
    expect(screen.getByTestId('identificador')).toHaveTextContent('admin')
    expect(obtenerTokenCsrf()).toBe(SESION_VALIDA.token_csrf)
  })

  it('con GET /sesion → 401 pasa a anónima sin motivo', async () => {
    simularSinSesion()
    renderizar()
    await waitFor(() => expect(fase()).toBe('anonima'))
    expect(screen.getByTestId('motivo')).toHaveTextContent('null')
  })

  it('sin conexión no inventa una sesión: muestra un error recuperable', async () => {
    const usuario = userEvent.setup()
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(() => Promise.resolve(respuestaJson(SESION_VALIDA)))
    renderizar()
    await waitFor(() => expect(fase()).toBe('error'))
    expect(screen.getByTestId('mensaje')).toHaveTextContent('No se pudo conectar con el servidor.')

    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(fase()).toBe('autenticada'))
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('con un 5xx tampoco inventa una sesión', async () => {
    simularApi({ 'GET /api/v1/sesion': () => new Response('fallo', { status: 503 }) })
    renderizar()
    await waitFor(() => expect(fase()).toBe('error'))
    expect(screen.getByTestId('mensaje')).toHaveTextContent('El servidor respondió con un error.')
  })

  it('al recuperar el foco revalida la sesión y, con 401, pasa a expirada', async () => {
    let valida = true
    const fetch = simularApi({ 'GET /api/v1/sesion': () => (valida ? respuestaJson(SESION_VALIDA) : respuestaSinSesion()) })
    renderizar()
    await waitFor(() => expect(fase()).toBe('autenticada'))

    valida = false
    recuperarFoco()
    await waitFor(() => expect(fase()).toBe('anonima'))
    expect(screen.getByTestId('motivo')).toHaveTextContent('expirada')
    expect(llamadasGetSesion(fetch)).toHaveLength(2)
    expect(obtenerTokenCsrf()).toBeNull()
  })

  it('al volver a la pestaña (visibilitychange) también revalida', async () => {
    const fetch = simularApi()
    renderizar()
    await waitFor(() => expect(fase()).toBe('autenticada'))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(llamadasGetSesion(fetch)).toHaveLength(2))
    expect(fase()).toBe('autenticada')
  })

  it('si la revalidación falla por red, conserva la sesión', async () => {
    let conRed = true
    const fetch = simularApi({
      'GET /api/v1/sesion': () => (conRed ? respuestaJson(SESION_VALIDA) : Promise.reject(new TypeError('Failed to fetch'))),
    })
    renderizar()
    await waitFor(() => expect(fase()).toBe('autenticada'))
    conRed = false
    recuperarFoco()
    await waitFor(() => expect(llamadasGetSesion(fetch)).toHaveLength(2))
    // Deja que la respuesta fallida termine de procesarse antes de comprobar.
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 0))
    })
    expect(fase()).toBe('autenticada')
  })

  it('no revalida mientras no hay sesión', async () => {
    const fetch = simularSinSesion()
    renderizar()
    await waitFor(() => expect(fase()).toBe('anonima'))
    recuperarFoco()
    expect(llamadasGetSesion(fetch)).toHaveLength(1)
  })

  it('un 401 de un endpoint privado pasa a "sesión expirada"', async () => {
    simularApi({ 'GET /api/v1/productos': respuestaSinSesion })
    renderizar()
    await waitFor(() => expect(fase()).toBe('autenticada'))
    await act(async () => {
      await expect(obtenerJson('/productos')).rejects.toThrow()
    })
    expect(fase()).toBe('anonima')
    expect(screen.getByTestId('motivo')).toHaveTextContent('expirada')
  })

  it('useSesion fuera del proveedor lanza un error claro', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<EstadoVisible />)).toThrow('useSesion debe usarse dentro de <ProveedorSesion>.')
  })
})
