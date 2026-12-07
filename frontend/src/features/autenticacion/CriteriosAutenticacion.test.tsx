// Criterios de aceptación de la issue 03 (RF-01, RF-02) que no cubrían las demás pruebas:
// ver/ocultar la contraseña, estado de servicios en la página de inicio de sesión, fallos de
// GET /sesion sin redirección, rutas privadas sin sesión y acceso tras cerrar sesión.
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router'
import { describe, expect, it } from 'vitest'
import { obtenerTokenCsrf } from '../../api/cliente'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { MODULOS } from '../../routes/modulos'
import { RutasApp } from '../../routes/RutasApp'
import { SESION_VALIDA, simularApi, simularSinSesion } from '../../test/simularApi'
import { respuestaJson } from '../../test/simularSalud'
import { ProveedorSesion } from './ProveedorSesion'

/** Permite navegar desde la prueba, como lo haría la persona escribiendo una URL o con "Atrás". */
const navegacion: { ir: NavigateFunction | null } = { ir: null }

function CapturarNavegacion() {
  const navegar = useNavigate()
  useEffect(() => {
    navegacion.ir = navegar
  }, [navegar])
  return null
}

function renderizarEn(ruta = '/iniciar-sesion') {
  const usuario = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <CapturarNavegacion />
          <RutasApp />
        </ProveedorSesion>
      </ProveedorAvisos>
    </MemoryRouter>,
  )
  return usuario
}

function irA(ruta: string) {
  act(() => {
    void navegacion.ir?.(ruta)
  })
}

async function formularioInicio() {
  return screen.findByRole('form', { name: 'Iniciar sesión' })
}

function panelDeMarca(): HTMLElement {
  // CSS Modules sin ámbito en las pruebas (vite.config.ts): la clase conserva su nombre.
  const panel = document.querySelector<HTMLElement>('.panelMarca')
  if (!panel) throw new Error('No se encontró el panel de marca del layout de autenticación.')
  return panel
}

async function iniciarCon(usuario: ReturnType<typeof userEvent.setup>, nombre: string, clave: string) {
  await usuario.type(screen.getByLabelText('Usuario'), nombre)
  await usuario.type(screen.getByLabelText('Contraseña'), clave)
  await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
}

describe('Página de inicio de sesión: ver contraseña y estado de servicios', () => {
  it('"Mostrar contraseña" / "Ocultar contraseña" alterna el type del campo y conserva el valor', async () => {
    simularSinSesion()
    const usuario = renderizarEn()
    await formularioInicio()
    const campo = screen.getByLabelText('Contraseña')
    await usuario.type(campo, 'mi-clave')
    expect(campo).toHaveAttribute('type', 'password')
    expect(screen.queryByRole('button', { name: 'Ocultar contraseña' })).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(campo).toHaveAttribute('type', 'text')
    expect(campo).toHaveValue('mi-clave')
    expect(screen.queryByRole('button', { name: 'Mostrar contraseña' })).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(campo).toHaveAttribute('type', 'password')
    expect(campo).toHaveValue('mi-clave')
  })

  it('el botón de ver contraseña no envía el formulario', async () => {
    const fetch = simularSinSesion()
    const usuario = renderizarEn()
    await formularioInicio()
    await usuario.type(screen.getByLabelText('Usuario'), 'admin')
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave')
    await usuario.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(fetch.mock.calls.some(([, opciones]) => opciones?.method === 'POST')).toBe(false)
  })

  it('muestra el estado de los servicios en el panel de marca, fuera del formulario', async () => {
    simularSinSesion()
    renderizarEn()
    const formulario = await formularioInicio()
    const columna = panelDeMarca()
    expect(await within(columna).findByText('Servicios conectados')).toBeInTheDocument()
    expect(within(columna).getByRole('status')).toHaveTextContent('Servicios conectados')
    expect(within(columna).getByRole('button', { name: 'Verificar la conexión de nuevo' })).toBeInTheDocument()
    expect(columna).not.toContainElement(formulario)
    expect(within(formulario).queryByText('Servicios conectados')).not.toBeInTheDocument()
  })

  it('si el backend no responde, el panel de marca lo indica sin ocultar el formulario', async () => {
    simularSinSesion({ 'GET /api/v1/salud': () => Promise.reject(new TypeError('Failed to fetch')) })
    renderizarEn()
    await formularioInicio()
    expect(await within(panelDeMarca()).findByText('Sin conexión con el servidor')).toBeInTheDocument()
    expect(screen.getByLabelText('Usuario')).toBeInTheDocument()
  })
})

describe('GET /sesion falla al cargar una ruta privada', () => {
  it.each([
    ['503', () => respuestaJson({ detail: 'Servicio no disponible.' }, 503), 'El servidor respondió con un error.'],
    ['500', () => new Response('fallo', { status: 500 }), 'El servidor respondió con un error.'],
    ['red', () => Promise.reject(new TypeError('Failed to fetch')), 'No se pudo conectar con el servidor.'],
  ])('con %s no redirige al inicio de sesión y ofrece "Reintentar"', async (_caso, fallo, mensaje) => {
    let falla = true
    simularApi({ 'GET /api/v1/sesion': () => (falla ? fallo() : respuestaJson(SESION_VALIDA)) })
    const usuario = renderizarEn('/productos')

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('No se pudo verificar la sesión.')
    expect(alerta).toHaveTextContent(mensaje)
    expect(screen.queryByRole('form', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Productos' })).not.toBeInTheDocument()

    falla = false
    await usuario.click(within(alerta).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Productos' })).toBeInTheDocument()
  })

  it('si "Reintentar" vuelve a fallar, sigue sin redirigir', async () => {
    simularApi({ 'GET /api/v1/sesion': () => new Response(null, { status: 502 }) })
    const usuario = renderizarEn('/facturas')
    await usuario.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
  })
})

describe('Criterios de aceptación de la issue 03', () => {
  it.each([...MODULOS.map((modulo) => modulo.ruta), '/', '/ruta-inexistente', '/desarrollo/componentes'])(
    'sin sesión, %s lleva al inicio de sesión y no muestra el contenido',
    async (ruta) => {
      simularSinSesion()
      renderizarEn(ruta)
      await formularioInicio()
      expect(screen.queryByRole('navigation', { name: 'Módulos' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument()
    },
  )

  it('credenciales incorrectas no dan acceso: no hay token CSRF y las rutas privadas siguen cerradas', async () => {
    simularSinSesion({
      'POST /api/v1/sesion': () => respuestaJson({ detail: 'Usuario o contraseña incorrectos.' }, 401),
    })
    const usuario = renderizarEn()
    await formularioInicio()
    await iniciarCon(usuario, 'admin', 'incorrecta')
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos.')
    expect(obtenerTokenCsrf()).toBeNull()

    irA('/productos')
    expect(await formularioInicio()).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Productos' })).not.toBeInTheDocument()
  })

  it('credenciales válidas dan acceso a todas las rutas privadas', async () => {
    simularSinSesion()
    const usuario = renderizarEn()
    await formularioInicio()
    await iniciarCon(usuario, 'admin', 'correcta')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(obtenerTokenCsrf()).toBe(SESION_VALIDA.token_csrf)
    for (const modulo of MODULOS) {
      irA(modulo.ruta)
      expect(await screen.findByRole('heading', { level: 1, name: modulo.titulo })).toBeInTheDocument()
    }
  })

  it('tras cerrar sesión, volver a una ruta privada exige iniciar sesión de nuevo', async () => {
    const fetch = simularApi()
    const usuario = renderizarEn('/productos')
    await screen.findByRole('heading', { level: 1, name: 'Productos' })
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await formularioInicio()
    expect(obtenerTokenCsrf()).toBeNull()

    const getsAntes = fetch.mock.calls.filter(
      ([url, opciones]) => url === '/api/v1/sesion' && (opciones?.method ?? 'GET') === 'GET',
    ).length
    irA('/productos')
    expect(await formularioInicio()).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Productos' })).not.toBeInTheDocument()
    // No se recupera la sesión por su cuenta: ni al navegar ni al volver a la ventana.
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    const getsDespues = fetch.mock.calls.filter(
      ([url, opciones]) => url === '/api/v1/sesion' && (opciones?.method ?? 'GET') === 'GET',
    ).length
    expect(getsDespues).toBe(getsAntes)
    expect(screen.queryByRole('navigation', { name: 'Módulos' })).not.toBeInTheDocument()
  })

  it('una respuesta de GET /sesion que llega después de cerrar sesión no reabre el acceso', async () => {
    await cerrarConRevalidacionPendiente()
    expect(screen.getByRole('form', { name: 'Iniciar sesión' })).toBeInTheDocument()
    irA('/productos')
    expect(await formularioInicio()).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Productos' })).not.toBeInTheDocument()
  })

  // Defecto detectado por QA y por la revisión de seguridad (issue 03), ya corregido:
  // `consultarSesion` guardaba el token CSRF aunque ProveedorSesion descartara la respuesta.
  it('tras cerrar sesión, una respuesta obsoleta de GET /sesion no restaura el token CSRF', async () => {
    await cerrarConRevalidacionPendiente()
    expect(obtenerTokenCsrf()).toBeNull()
  })
})

/** Deja una revalidación de GET /sesion en curso, cierra sesión y después la responde con 200. */
async function cerrarConRevalidacionPendiente() {
  let responderGet: ((respuesta: Response) => void) | null = null
  let retener = false
  simularApi({
    'GET /api/v1/sesion': () =>
      retener ? new Promise<Response>((resolver) => (responderGet = resolver)) : respuestaJson(SESION_VALIDA),
  })
  const usuario = renderizarEn('/productos')
  await screen.findByRole('heading', { level: 1, name: 'Productos' })

  // Revalidación en curso al volver a la ventana; mientras tanto, se cierra la sesión.
  // Se repite el foco hasta que el GET retenido esté en curso: si otra revalidación seguía
  // pendiente, ProveedorSesion ignora el foco (no lanza dos a la vez).
  retener = true
  await waitFor(() => {
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(responderGet).not.toBeNull()
  })
  await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
  await formularioInicio()
  expect(obtenerTokenCsrf()).toBeNull()

  await act(async () => responderGet?.(respuestaJson(SESION_VALIDA)))
}
