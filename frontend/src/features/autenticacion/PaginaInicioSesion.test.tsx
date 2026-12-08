import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import { respuestaJson } from '../../test/simularSalud'
import {
  respuestaSinSesion,
  SESION_VALIDA,
  simularApi,
  simularSinSesion,
  type Manejador,
} from '../../test/simularApi'
import { ProveedorSesion } from './ProveedorSesion'

type Entrada = string | { pathname: string; state?: unknown }

function renderizarEn(entrada: Entrada = '/iniciar-sesion') {
  const usuario = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[entrada]}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <RutasApp />
        </ProveedorSesion>
      </ProveedorAvisos>
    </MemoryRouter>,
  )
  return usuario
}

async function formulario() {
  return screen.findByRole('form', { name: 'Iniciar sesión' })
}

function campoUsuario() {
  return screen.getByLabelText('Usuario')
}

function campoContrasena() {
  return screen.getByLabelText('Contraseña')
}

function botonIniciar() {
  return screen.getByRole('button', { name: 'Iniciar sesión' })
}

async function completarYEnviar(usuario: ReturnType<typeof userEvent.setup>, nombre = 'admin', clave = 'secreta') {
  await usuario.type(campoUsuario(), nombre)
  await usuario.type(campoContrasena(), clave)
  await usuario.click(botonIniciar())
}

/** Sin sesión al cargar; POST /sesion responde con `alIniciar`. */
function simularInicio(alIniciar: Manejador) {
  return simularSinSesion({ 'POST /api/v1/sesion': alIniciar })
}

describe('Página de inicio de sesión', () => {
  beforeEach(() => {
    document.title = ''
  })

  it('tiene un main con h1, un formulario con nombre y campos con autocompletado', async () => {
    simularSinSesion()
    renderizarEn()
    const form = await formulario()
    const principal = screen.getByRole('main')
    expect(within(principal).getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(principal).toContainElement(form)
    expect(campoUsuario()).toHaveAttribute('autocomplete', 'username')
    expect(campoContrasena()).toHaveAttribute('type', 'password')
    expect(campoContrasena()).toHaveAttribute('autocomplete', 'current-password')
    expect(document.title).toBe('Iniciar sesión | SIRA')
    // Va fuera del layout principal: sin menú de módulos ni botón de cerrar sesión.
    expect(screen.queryByRole('navigation', { name: 'Módulos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument()
  })

  it('valida los campos vacíos junto al campo, enfoca el primero y no llama al servidor', async () => {
    const fetch = simularSinSesion()
    const usuario = renderizarEn()
    await formulario()
    await usuario.click(botonIniciar())

    expect(campoUsuario()).toHaveAttribute('aria-invalid', 'true')
    expect(campoUsuario()).toHaveAccessibleDescription('Ingresa tu usuario.')
    expect(campoContrasena()).toHaveAttribute('aria-invalid', 'true')
    expect(campoContrasena()).toHaveAccessibleDescription('Ingresa tu contraseña.')
    expect(campoUsuario()).toHaveFocus()
    expect(fetch.mock.calls.some(([, opciones]) => opciones?.method === 'POST')).toBe(false)
  })

  it('un usuario de solo espacios es inválido; con usuario y sin contraseña, enfoca la contraseña', async () => {
    simularSinSesion()
    const usuario = renderizarEn()
    await formulario()
    await usuario.type(campoUsuario(), '   ')
    await usuario.click(botonIniciar())
    expect(campoUsuario()).toHaveAccessibleDescription('Ingresa tu usuario.')

    await usuario.clear(campoUsuario())
    await usuario.type(campoUsuario(), 'admin')
    expect(campoUsuario()).not.toHaveAttribute('aria-invalid')
    await usuario.click(botonIniciar())
    expect(campoContrasena()).toHaveAttribute('aria-invalid', 'true')
    expect(campoContrasena()).toHaveFocus()
  })

  it('envía el usuario recortado y la contraseña tal cual, y entra al inicio', async () => {
    const fetch = simularInicio(() => respuestaJson(SESION_VALIDA))
    const usuario = renderizarEn()
    await formulario()
    await completarYEnviar(usuario, '  admin  ', ' clave ')

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    const post = fetch.mock.calls.find(([, opciones]) => opciones?.method === 'POST')
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ identificador: 'admin', contrasena: ' clave ' })
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
  })

  it('mientras envía, el botón queda en carga e ignora nuevos envíos', async () => {
    let responder: (respuesta: Response) => void = () => {}
    const fetch = simularInicio(() => new Promise<Response>((resolver) => (responder = resolver)))
    const usuario = renderizarEn()
    await formulario()
    await completarYEnviar(usuario)

    expect(botonIniciar()).toHaveAttribute('aria-busy', 'true')
    await usuario.click(botonIniciar())
    expect(fetch.mock.calls.filter(([, opciones]) => opciones?.method === 'POST')).toHaveLength(1)

    await act(async () => responder(respuestaJson(SESION_VALIDA)))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('con 401 muestra el mensaje genérico del servidor y no revela qué dato falló', async () => {
    simularInicio(() => respuestaJson({ detail: 'Usuario o contraseña incorrectos.' }, 401))
    const usuario = renderizarEn()
    await formulario()
    await completarYEnviar(usuario)

    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos.')
    expect(botonIniciar()).not.toHaveAttribute('aria-busy')
    // Un 401 del inicio de sesión no es una sesión expirada.
    expect(screen.queryByText('Tu sesión expiró. Inicia sesión de nuevo.')).not.toBeInTheDocument()
    expect(campoUsuario()).not.toHaveAttribute('aria-invalid')
  })

  it('con 429 muestra el detail del servidor', async () => {
    const detalle = 'Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.'
    simularInicio(
      () =>
        new Response(JSON.stringify({ detail: detalle }), {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '900' },
        }),
    )
    const usuario = renderizarEn()
    await formulario()
    await completarYEnviar(usuario)
    expect(await screen.findByRole('alert')).toHaveTextContent(detalle)
  })

  it('sin conexión muestra "No se pudo conectar con el servidor."', async () => {
    simularInicio(() => Promise.reject(new TypeError('Failed to fetch')))
    const usuario = renderizarEn()
    await formulario()
    await completarYEnviar(usuario)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor.')
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
  })

  it('con 422 muestra los errores del servidor junto a cada campo', async () => {
    simularInicio(() =>
      respuestaJson(
        { detail: 'Revisa los datos enviados.', errores: [{ campo: 'contrasena', mensaje: 'La contraseña es demasiado larga.' }] },
        422,
      ),
    )
    const usuario = renderizarEn()
    await formulario()
    await completarYEnviar(usuario)
    expect(await screen.findByRole('alert')).toHaveTextContent('Revisa los datos enviados.')
    expect(campoContrasena()).toHaveAccessibleDescription('La contraseña es demasiado larga.')
    expect(campoContrasena()).toHaveFocus()
  })

  it('tras iniciar sesión vuelve a la ruta de origen (desde)', async () => {
    simularInicio(() => respuestaJson(SESION_VALIDA))
    const usuario = renderizarEn('/facturas')
    // La ruta protegida redirige al inicio de sesión recordando /facturas.
    await formulario()
    await completarYEnviar(usuario)
    expect(await screen.findByRole('heading', { level: 1, name: 'Facturas' })).toBeInTheDocument()
  })

  it.each(['https://malicioso.example/robar', '//malicioso.example', '/iniciar-sesion'])(
    'rechaza un origen no interno (%s) y entra al inicio',
    async (desde) => {
      simularInicio(() => respuestaJson(SESION_VALIDA))
      const usuario = renderizarEn({ pathname: '/iniciar-sesion', state: { desde } })
      await formulario()
      await completarYEnviar(usuario)
      expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    },
  )

  it('con sesión vigente, entrar en /iniciar-sesion lleva al inicio', async () => {
    simularApi()
    renderizarEn()
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
  })

  it('mientras verifica la sesión no muestra el formulario', async () => {
    simularSinSesion()
    renderizarEn()
    // El layout de autenticación ya está (con el estado de servicios); la hoja muestra la carga.
    expect(screen.getAllByRole('status').some((estado) => estado.textContent === 'Verificando sesión…')).toBe(true)
    expect(screen.queryByRole('form', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
    await formulario()
  })

  it('si la sesión expira (401 al revalidar), avisa y tras iniciar de nuevo vuelve a la página', async () => {
    let valida = true
    simularApi({ 'GET /api/v1/sesion': () => (valida ? respuestaJson(SESION_VALIDA) : respuestaSinSesion()) })
    const usuario = renderizarEn('/productos')
    expect(await screen.findByRole('heading', { level: 1, name: 'Productos' })).toBeInTheDocument()

    valida = false
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await formulario()
    // La columna de tinta tiene su propia región de estado (servicios); el aviso es la otra.
    expect(
      screen.getAllByRole('status').find((region) => region.textContent?.includes('Tu sesión expiró. Inicia sesión de nuevo.')),
    ).toBeDefined()

    valida = true
    await completarYEnviar(usuario)
    expect(await screen.findByRole('heading', { level: 1, name: 'Productos' })).toBeInTheDocument()
  })

  it('un error del servidor sustituye el aviso de sesión expirada', async () => {
    let valida = true
    simularApi({
      'GET /api/v1/sesion': () => (valida ? respuestaJson(SESION_VALIDA) : respuestaSinSesion()),
      'POST /api/v1/sesion': () => respuestaJson({ detail: 'Usuario o contraseña incorrectos.' }, 401),
    })
    const usuario = renderizarEn('/productos')
    await screen.findByRole('heading', { level: 1, name: 'Productos' })
    valida = false
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await formulario()
    await completarYEnviar(usuario)
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos.')
    expect(screen.queryByText('Tu sesión expiró. Inicia sesión de nuevo.')).not.toBeInTheDocument()
  })
})

describe('Layout de autenticación (pantalla independiente)', () => {
  it('ocupa la pantalla sin menú lateral, barra superior, campana ni navegación', async () => {
    simularSinSesion()
    renderizarEn()
    await formulario()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Menú principal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /notificaciones|alertas/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Saltar al contenido' })).not.toBeInTheDocument()
    expect(screen.getByText('SIRA')).toBeInTheDocument()
    // El formulario va en el único main; la marca, fuera de él.
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('form', { name: 'Iniciar sesión' }))
    expect(screen.getByRole('main')).not.toContainElement(screen.getByText('SIRA'))
    expect(screen.getByText(/^Acceso restringido\./)).toBeInTheDocument()
  })

  it('tras iniciar sesión aparece el layout principal con su menú y el inicio de sesión desaparece', async () => {
    simularInicio(() => respuestaJson(SESION_VALIDA))
    const usuario = renderizarEn()
    await formulario()
    await completarYEnviar(usuario)
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Módulos' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
    expect(screen.queryByText('Sistema de Inventario y Registro Automatizado')).not.toBeInTheDocument()
  })

  it('mientras envía, los campos quedan de solo lectura', async () => {
    let responder: (respuesta: Response) => void = () => {}
    simularInicio(() => new Promise<Response>((resolver) => (responder = resolver)))
    const usuario = renderizarEn()
    await formulario()
    await completarYEnviar(usuario)
    expect(campoUsuario()).toHaveAttribute('readonly')
    expect(campoContrasena()).toHaveAttribute('readonly')
    await act(async () => responder(respuestaJson({ detail: 'Usuario o contraseña incorrectos.' }, 401)))
    expect(campoUsuario()).not.toHaveAttribute('readonly')
    expect(campoContrasena()).not.toHaveAttribute('readonly')
  })

  it('avisa si Bloq Mayús está activado al escribir la contraseña', async () => {
    simularSinSesion()
    const usuario = renderizarEn()
    await formulario()
    await usuario.click(campoContrasena())
    await usuario.keyboard('{CapsLock}a')
    expect(campoContrasena()).toHaveAccessibleDescription('Bloq Mayús está activado.')
    await usuario.keyboard('{CapsLock}b')
    expect(campoContrasena()).not.toHaveAccessibleDescription('Bloq Mayús está activado.')
  })
})
