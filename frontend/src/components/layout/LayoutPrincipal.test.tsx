import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RutasApp } from '../../routes/RutasApp'
import { simularSalud } from '../../test/simularSalud'
import { ProveedorAvisos } from '../ui/ProveedorAvisos'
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
        <RutasApp />
      </ProveedorAvisos>
    </MemoryRouter>,
  )
  await screen.findByText('Servicios conectados')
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
    simularSalud()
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
    simularSalud()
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
    simularSalud()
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
