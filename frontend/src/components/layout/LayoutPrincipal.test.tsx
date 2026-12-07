import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RutasApp } from '../../routes/RutasApp'
import { ProveedorSesion } from '../../features/autenticacion/ProveedorSesion'
import { cabecerasDe, SESION_VALIDA, simularApi } from '../../test/simularApi'
import { respuestaJson } from '../../test/simularSalud'
import { ProveedorAvisos } from '../ui/ProveedorAvisos'
import { CLAVE_PREFERENCIA_MENU } from '../../hooks/usePreferenciaMenu'
import { CONSULTA_MOVIL } from './LayoutPrincipal'

/**
 * matchMedia controlable: permite cambiar de móvil a escritorio con la app abierta y
 * avisa a los oyentes como lo haría el navegador.
 */
function simularPantallaCambiante(inicialMovil: boolean) {
  let movil = inicialMovil
  const oyentes = new Set<() => void>()
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (consulta: string) =>
      ({
        get matches() {
          return consulta === CONSULTA_MOVIL && movil
        },
        media: consulta,
        onchange: null,
        addEventListener: (_tipo: string, oyente: () => void) => oyentes.add(oyente),
        removeEventListener: (_tipo: string, oyente: () => void) => oyentes.delete(oyente),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  )
  return (nuevoMovil: boolean) => {
    movil = nuevoMovil
    act(() => oyentes.forEach((oyente) => oyente()))
  }
}

/** Hace que la consulta de pantalla móvil se cumpla (el resto de consultas, no). */
function simularPantallaMovil() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (consulta: string) =>
      ({
        matches: consulta === CONSULTA_MOVIL,
        media: consulta,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  )
}

async function renderizarEn(ruta = '/dashboard') {
  const usuario = userEvent.setup()
  const resultado = render(
    <MemoryRouter initialEntries={[ruta]}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <RutasApp />
        </ProveedorSesion>
      </ProveedorAvisos>
    </MemoryRouter>,
  )
  // Con el menú contraído el estado aparece dos veces (texto para lectores y tooltip).
  await screen.findAllByText('Servicios conectados')
  return { usuario, ...resultado }
}

/** El aside del menú; se busca por id porque, cerrado en móvil, queda inerte. */
function menuLateral() {
  const menu = document.getElementById('menu-principal')
  if (!menu) throw new Error('No se encontró el menú lateral.')
  return menu
}

function columnaPrincipal() {
  const columna = screen.getByRole('main').parentElement
  if (!columna) throw new Error('No se encontró la columna principal.')
  return columna
}

describe('LayoutPrincipal en escritorio', () => {
  beforeEach(() => {
    simularApi()
  })

  it('no muestra el botón de menú y el menú lateral no está inerte', async () => {
    await renderizarEn()
    expect(screen.queryByRole('button', { name: 'Abrir menú' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cerrar menú' })).not.toBeInTheDocument()
    expect(menuLateral()).not.toHaveAttribute('inert')
    expect(columnaPrincipal()).not.toHaveAttribute('inert')
  })

  it('la barra superior muestra la campana de alertas', async () => {
    await renderizarEn()
    expect(screen.getByRole('button', { name: 'Alertas de existencias' })).toBeInTheDocument()
  })
})

describe('LayoutPrincipal en móvil', () => {
  beforeEach(() => {
    simularApi()
    simularPantallaMovil()
  })

  it('el botón de menú indica que el menú está cerrado y lo controla', async () => {
    await renderizarEn()
    const abrir = screen.getByRole('button', { name: 'Abrir menú' })
    expect(abrir).toHaveAttribute('aria-expanded', 'false')
    expect(abrir).toHaveAttribute('aria-controls', 'menu-principal')
    expect(menuLateral()).toHaveAttribute('inert')
    expect(menuLateral()).toHaveAttribute('aria-label', 'Menú principal')
    expect(columnaPrincipal()).not.toHaveAttribute('inert')
  })

  it('al abrir, el foco pasa al botón de cerrar y el resto de la página queda inerte', async () => {
    const { usuario } = await renderizarEn()
    const abrir = screen.getByRole('button', { name: 'Abrir menú' })
    await usuario.click(abrir)

    expect(abrir).toHaveAttribute('aria-expanded', 'true')
    expect(menuLateral()).not.toHaveAttribute('inert')
    expect(within(menuLateral()).getByRole('button', { name: 'Cerrar menú' })).toHaveFocus()
    expect(columnaPrincipal()).toHaveAttribute('inert')
  })

  it('Escape cierra el menú y devuelve el foco al botón de menú', async () => {
    const { usuario } = await renderizarEn()
    const abrir = screen.getByRole('button', { name: 'Abrir menú' })
    await usuario.click(abrir)
    await usuario.keyboard('{Escape}')

    expect(abrir).toHaveAttribute('aria-expanded', 'false')
    expect(menuLateral()).toHaveAttribute('inert')
    expect(columnaPrincipal()).not.toHaveAttribute('inert')
    expect(abrir).toHaveFocus()
  })

  it('el botón de cerrar cierra el menú y devuelve el foco al botón de menú', async () => {
    const { usuario } = await renderizarEn()
    const abrir = screen.getByRole('button', { name: 'Abrir menú' })
    await usuario.click(abrir)
    await usuario.click(within(menuLateral()).getByRole('button', { name: 'Cerrar menú' }))

    expect(abrir).toHaveAttribute('aria-expanded', 'false')
    expect(menuLateral()).toHaveAttribute('inert')
    expect(abrir).toHaveFocus()
  })

  it('pulsar el fondo oscurecido cierra el menú', async () => {
    const { usuario, container } = await renderizarEn()
    const abrir = screen.getByRole('button', { name: 'Abrir menú' })
    await usuario.click(abrir)
    const velo = container.querySelector('.velo')
    expect(velo).not.toBeNull()
    await usuario.click(velo as HTMLElement)

    expect(abrir).toHaveAttribute('aria-expanded', 'false')
    expect(container.querySelector('.velo')).toBeNull()
    expect(abrir).toHaveFocus()
  })

  it('elegir un módulo cierra el menú, navega y lleva el foco al contenido', async () => {
    const { usuario } = await renderizarEn()
    const abrir = screen.getByRole('button', { name: 'Abrir menú' })
    await usuario.click(abrir)
    await usuario.click(within(menuLateral()).getByRole('link', { name: 'Facturas' }))

    expect(abrir).toHaveAttribute('aria-expanded', 'false')
    expect(menuLateral()).toHaveAttribute('inert')
    expect(screen.getByRole('heading', { level: 1, name: 'Facturas' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
  })
})

describe('LayoutPrincipal al cambiar el tamaño de pantalla', () => {
  beforeEach(() => {
    simularApi()
  })

  it('abierto en móvil es un panel modal y deja inerte también el enlace de salto', async () => {
    simularPantallaMovil()
    const { usuario } = await renderizarEn()
    await usuario.click(screen.getByRole('button', { name: 'Abrir menú' }))

    expect(menuLateral()).toHaveAttribute('role', 'dialog')
    expect(menuLateral()).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByText('Saltar al contenido')).toHaveAttribute('inert')
  })

  it('al pasar a escritorio se cierra el menú y no se reabre al volver a móvil', async () => {
    const cambiarAMovil = simularPantallaCambiante(true)
    const { usuario } = await renderizarEn()
    await usuario.click(screen.getByRole('button', { name: 'Abrir menú' }))
    expect(columnaPrincipal()).toHaveAttribute('inert')

    cambiarAMovil(false)
    expect(screen.queryByRole('button', { name: 'Abrir menú' })).not.toBeInTheDocument()
    expect(menuLateral()).not.toHaveAttribute('role')
    expect(columnaPrincipal()).not.toHaveAttribute('inert')

    cambiarAMovil(true)
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute('aria-expanded', 'false')
    expect(menuLateral()).toHaveAttribute('inert')
    expect(columnaPrincipal()).not.toHaveAttribute('inert')
  })
})

describe('Cuenta y cierre de sesión en la barra superior', () => {
  it('en escritorio muestra el identificador de la cuenta y "Cerrar sesión" con texto visible', async () => {
    simularApi()
    await renderizarEn()
    const barra = screen.getByRole('button', { name: 'Ocultar menú' }).closest('header')
    if (!barra) throw new Error('No se encontró la barra superior.')
    expect(within(barra).getByText(SESION_VALIDA.identificador)).toBeInTheDocument()
    expect(within(barra).getByText('Sesión iniciada como')).toHaveClass('solo-lectores')
    const cerrar = within(barra).getByRole('button', { name: 'Cerrar sesión' })
    expect(cerrar).toHaveTextContent('Cerrar sesión')
  })

  it('en móvil oculta el identificador y usa un botón de icono con la misma etiqueta', async () => {
    simularApi()
    simularPantallaMovil()
    await renderizarEn()
    expect(screen.queryByText(SESION_VALIDA.identificador)).not.toBeInTheDocument()
    const cerrar = screen.getByRole('button', { name: 'Cerrar sesión' })
    expect(cerrar).toHaveAttribute('aria-label', 'Cerrar sesión')
  })

  it('cerrar sesión envía DELETE con el token CSRF y lleva al inicio de sesión con "Cerraste sesión."', async () => {
    const fetch = simularApi()
    const { usuario } = await renderizarEn('/productos')
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    // La página de inicio de sesión también muestra el estado de los servicios (otra región status).
    expect(screen.getAllByRole('status').find((region) => region.textContent?.includes('Cerraste sesión.'))).toBeDefined()
    const borrado = fetch.mock.calls.find(([url, opciones]) => url === '/api/v1/sesion' && opciones?.method === 'DELETE')
    expect(cabecerasDe(borrado?.[1])['x-csrf-token']).toBe(SESION_VALIDA.token_csrf)
    // Ningún GET lleva el token.
    const gets = fetch.mock.calls.filter(([, opciones]) => (opciones?.method ?? 'GET') === 'GET')
    expect(gets.length).toBeGreaterThan(0)
    gets.forEach(([, opciones]) => expect(cabecerasDe(opciones)).not.toHaveProperty('x-csrf-token'))
  })

  it('mientras cierra, el botón queda en carga e ignora nuevos clics', async () => {
    let responder: (respuesta: Response) => void = () => {}
    const fetch = simularApi({ 'DELETE /api/v1/sesion': () => new Promise<Response>((resolver) => (responder = resolver)) })
    const { usuario } = await renderizarEn()
    const cerrar = screen.getByRole('button', { name: 'Cerrar sesión' })
    await usuario.click(cerrar)
    expect(cerrar).toHaveAttribute('aria-busy', 'true')
    await usuario.click(cerrar)
    expect(fetch.mock.calls.filter(([, opciones]) => opciones?.method === 'DELETE')).toHaveLength(1)

    await act(async () => responder(new Response(null, { status: 204 })))
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
  })

  it('si el cierre falla por red, lo avisa y la sesión sigue abierta', async () => {
    simularApi({ 'DELETE /api/v1/sesion': () => Promise.reject(new TypeError('Failed to fetch')) })
    const { usuario } = await renderizarEn('/productos')
    const cerrar = screen.getByRole('button', { name: 'Cerrar sesión' })
    await usuario.click(cerrar)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No se pudo cerrar la sesión.')
    expect(aviso).toHaveTextContent('No se pudo conectar con el servidor.')
    expect(screen.getByRole('heading', { level: 1, name: 'Productos' })).toBeInTheDocument()
    expect(cerrar).not.toHaveAttribute('aria-busy')
    expect(screen.queryByRole('heading', { level: 1, name: 'Iniciar sesión' })).not.toBeInTheDocument()
  })

  it('si el servidor rechaza el cierre (403), muestra su mensaje y no finge que se cerró', async () => {
    const detalle = 'La solicitud no se pudo verificar. Recarga la página e inténtalo de nuevo.'
    simularApi({ 'DELETE /api/v1/sesion': () => respuestaJson({ detail: detalle }, 403) })
    const { usuario } = await renderizarEn()
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(detalle)
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
  })

  it('si la sesión ya había expirado (401 al cerrar), lleva al inicio de sesión como expirada', async () => {
    simularApi({
      'DELETE /api/v1/sesion': () =>
        respuestaJson({ detail: 'Tu sesión no es válida o expiró. Inicia sesión de nuevo.' }, 401),
    })
    const { usuario } = await renderizarEn()
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    // La página de inicio de sesión también muestra el estado de los servicios (otra región status).
    expect(screen.getAllByRole('status').find((region) => region.textContent?.includes('Tu sesión expiró. Inicia sesión de nuevo.'))).toBeDefined()
    expect(screen.queryByText('No se pudo cerrar la sesión.')).not.toBeInTheDocument()
  })
})

function guardarPreferencia(contraido: boolean, oculto: boolean) {
  window.localStorage.setItem(CLAVE_PREFERENCIA_MENU, JSON.stringify({ contraido, oculto }))
}

function preferenciaGuardada(): unknown {
  return JSON.parse(window.localStorage.getItem(CLAVE_PREFERENCIA_MENU) ?? 'null')
}

function marco() {
  const elemento = document.querySelector('[data-menu]')
  if (!elemento) throw new Error('No se encontró el marco del layout.')
  return elemento
}

describe('Menú lateral plegable en escritorio', () => {
  beforeEach(() => {
    simularApi()
  })

  it('empieza expandido, con controles para contraer y ocultar', async () => {
    await renderizarEn()
    const contraer = within(menuLateral()).getByRole('button', { name: 'Contraer menú' })
    expect(contraer).toHaveAttribute('aria-expanded', 'true')
    expect(contraer).toHaveAttribute('aria-controls', 'menu-principal')
    const ocultar = screen.getByRole('button', { name: 'Ocultar menú' })
    expect(ocultar).toHaveAttribute('aria-expanded', 'true')
    expect(ocultar).toHaveAttribute('aria-controls', 'menu-principal')
    expect(marco()).toHaveAttribute('data-menu', 'expandido')
    expect(within(menuLateral()).getByText('Inventario y registro')).toBeInTheDocument()
  })

  it('contraer deja solo iconos con tooltip, conserva el foco y guarda la preferencia', async () => {
    const { usuario } = await renderizarEn()
    const contraer = within(menuLateral()).getByRole('button', { name: 'Contraer menú' })
    await usuario.click(contraer)

    expect(contraer).toHaveAccessibleName('Expandir menú')
    expect(contraer).toHaveAttribute('aria-expanded', 'false')
    expect(contraer).toHaveFocus()
    expect(marco()).toHaveAttribute('data-menu', 'contraido')
    expect(menuLateral()).toHaveAttribute('data-contraido')
    expect(within(menuLateral()).queryByText('Inventario y registro')).not.toBeInTheDocument()
    // Cada módulo conserva su nombre accesible y lo muestra como tooltip.
    const enlace = within(menuLateral()).getByRole('link', { name: 'Facturas' })
    expect(enlace).toHaveTextContent('Facturas')
    expect(preferenciaGuardada()).toEqual({ contraido: true, oculto: false })

    await usuario.click(contraer)
    expect(contraer).toHaveAccessibleName('Contraer menú')
    expect(marco()).toHaveAttribute('data-menu', 'expandido')
    expect(preferenciaGuardada()).toEqual({ contraido: false, oculto: false })
  })

  it('Esc oculta el tooltip del módulo enfocado sin mover el foco', async () => {
    guardarPreferencia(true, false)
    const { usuario } = await renderizarEn()
    const enlace = within(menuLateral()).getByRole('link', { name: 'Reportes' })
    enlace.focus()
    await usuario.keyboard('{Escape}')
    expect(enlace).toHaveAttribute('data-tooltip-oculto')
    expect(enlace).toHaveFocus()
  })

  it('ocultar libera el espacio, deja el menú inerte y muestra la marca en la barra', async () => {
    const { usuario } = await renderizarEn()
    const ocultar = screen.getByRole('button', { name: 'Ocultar menú' })
    await usuario.click(ocultar)

    expect(ocultar).toHaveAccessibleName('Mostrar menú')
    expect(ocultar).toHaveAttribute('aria-expanded', 'false')
    expect(ocultar).toHaveFocus()
    expect(marco()).toHaveAttribute('data-menu', 'oculto')
    expect(menuLateral()).toHaveAttribute('inert')
    // La barra superior (donde está el botón) muestra la marca mientras no hay menú.
    const barra = ocultar.closest('header')
    if (!barra) throw new Error('No se encontró la barra superior.')
    expect(within(barra).getByText('SIRA')).toBeInTheDocument()
    expect(preferenciaGuardada()).toEqual({ contraido: false, oculto: true })

    await usuario.click(ocultar)
    expect(marco()).toHaveAttribute('data-menu', 'expandido')
    expect(menuLateral()).not.toHaveAttribute('inert')
  })

  it('al mostrar el menú recupera el último ancho elegido', async () => {
    guardarPreferencia(true, true)
    const { usuario } = await renderizarEn()
    expect(marco()).toHaveAttribute('data-menu', 'oculto')
    await usuario.click(screen.getByRole('button', { name: 'Mostrar menú' }))
    expect(marco()).toHaveAttribute('data-menu', 'contraido')
  })

  it('al recargar respeta la preferencia guardada', async () => {
    guardarPreferencia(true, false)
    await renderizarEn('/productos')
    expect(marco()).toHaveAttribute('data-menu', 'contraido')
    expect(within(menuLateral()).getByRole('button', { name: 'Expandir menú' })).toBeInTheDocument()
    expect(within(menuLateral()).getByRole('link', { name: 'Productos' })).toHaveAttribute('aria-current', 'page')
  })

  it('en móvil ignora la preferencia de escritorio y la conserva', async () => {
    guardarPreferencia(true, true)
    simularPantallaMovil()
    const { usuario } = await renderizarEn()
    expect(marco()).toHaveAttribute('data-menu', 'movil')
    expect(screen.queryByRole('button', { name: 'Mostrar menú' })).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Abrir menú' }))
    expect(menuLateral()).not.toHaveAttribute('data-contraido')
    expect(menuLateral()).not.toHaveAttribute('data-oculto')
    expect(within(menuLateral()).getByText('Facturas')).toBeVisible()
    expect(preferenciaGuardada()).toEqual({ contraido: true, oculto: true })
  })
})

