import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { AlertaExistencias } from '../../types/alertas'
import { Campana, MAXIMO_CONTADOR } from './Campana'

const ALERTAS: AlertaExistencias[] = [
  { id: 1, titulo: 'Cemento gris 42,5 kg', detalle: '0 und · punto de reorden 20 und', nivel: 'critica', enlace: '/productos/1' },
  { id: 2, titulo: 'Arena fina', detalle: '15 und · punto de reorden 20 und', nivel: 'advertencia' },
]

function renderizar(alertas: AlertaExistencias[] | null) {
  const usuario = userEvent.setup()
  const resultado = render(
    <MemoryRouter>
      <button type="button">Fuera</button>
      <Campana alertas={alertas} />
    </MemoryRouter>,
  )
  return { usuario, ...resultado }
}

function botonCampana() {
  return screen.getByRole('button', { name: /^Alertas de existencias/ })
}

function panel() {
  const id = botonCampana().getAttribute('aria-controls')
  const elemento = id ? document.getElementById(id) : null
  if (!elemento) throw new Error('No se encontró el panel de alertas.')
  return elemento
}

describe('Campana', () => {
  it('sin fuente de alertas (null) no muestra contador y explica por qué', async () => {
    const { usuario, container } = renderizar(null)
    const boton = botonCampana()
    expect(boton).toHaveAccessibleName('Alertas de existencias')
    expect(container.querySelector('.contador')).toBeNull()
    expect(panel()).not.toBeVisible()

    await usuario.click(boton)
    expect(panel()).toBeVisible()
    expect(within(panel()).getByRole('heading', { name: 'Alertas de existencias' })).toBeInTheDocument()
    expect(panel()).toHaveTextContent(/control de puntos de reorden/)
    expect(within(panel()).queryByRole('list')).not.toBeInTheDocument()
  })

  it('con lista vacía indica que ningún producto requiere atención', async () => {
    const { usuario, container } = renderizar([])
    expect(botonCampana()).toHaveAccessibleName('Alertas de existencias')
    expect(container.querySelector('.contador')).toBeNull()

    await usuario.click(botonCampana())
    expect(
      within(panel()).getByText('Ningún producto está agotado ni por debajo de su punto de reorden.'),
    ).toBeVisible()
    expect(within(panel()).queryByRole('list')).not.toBeInTheDocument()
  })

  it('con alertas muestra el contador y la lista con su nivel', async () => {
    const { usuario, container } = renderizar(ALERTAS)
    const boton = botonCampana()
    expect(boton).toHaveAccessibleName('Alertas de existencias: 2 vigentes')
    const contador = container.querySelector('.contador')
    expect(contador).toHaveTextContent('2')
    expect(contador).toHaveAttribute('aria-hidden', 'true')

    await usuario.click(boton)
    const elementos = within(panel()).getAllByRole('listitem')
    expect(elementos).toHaveLength(2)
    expect(elementos[0]).toHaveTextContent('Cemento gris 42,5 kg')
    expect(elementos[0]).toHaveTextContent('0 und · punto de reorden 20 und')
    expect(within(elementos[0]).getByText('Crítica')).toBeInTheDocument()
    expect(within(elementos[1]).getByText('Advertencia')).toBeInTheDocument()
    expect(within(elementos[0]).getByRole('link')).toHaveAttribute('href', '/productos/1')
    expect(within(elementos[1]).queryByRole('link')).not.toBeInTheDocument()
  })

  it('usa el singular con una sola alerta', () => {
    renderizar([ALERTAS[0]])
    expect(botonCampana()).toHaveAccessibleName('Alertas de existencias: 1 vigente')
  })

  it(`limita el contador visible a ${MAXIMO_CONTADOR}+ pero anuncia la cantidad real`, () => {
    const muchas: AlertaExistencias[] = Array.from({ length: 150 }, (_, i) => ({
      id: i,
      titulo: `Producto ${i}`,
      nivel: 'advertencia',
    }))
    const { container } = renderizar(muchas)
    expect(container.querySelector('.contador')).toHaveTextContent('99+')
    expect(botonCampana()).toHaveAccessibleName('Alertas de existencias: 150 vigentes')
  })

  it('muestra exactamente 99 sin el signo +', () => {
    const justas: AlertaExistencias[] = Array.from({ length: MAXIMO_CONTADOR }, (_, i) => ({
      id: i,
      titulo: `Producto ${i}`,
      nivel: 'critica',
    }))
    const { container } = renderizar(justas)
    expect(container.querySelector('.contador')).toHaveTextContent(/^99$/)
  })

  it('alterna aria-expanded y la visibilidad del panel', async () => {
    const { usuario } = renderizar(ALERTAS)
    const boton = botonCampana()
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    await usuario.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    expect(panel()).toBeVisible()
    await usuario.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(panel()).not.toBeVisible()
  })

  it('Escape cierra el panel y devuelve el foco al botón', async () => {
    const { usuario } = renderizar(ALERTAS)
    const boton = botonCampana()
    await usuario.click(boton)
    // El foco entra al panel (primer enlace de alerta) antes de pulsar Escape.
    await usuario.tab()
    expect(within(panel()).getByRole('link')).toHaveFocus()

    await usuario.keyboard('{Escape}')
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(panel()).not.toBeVisible()
    expect(boton).toHaveFocus()
  })

  it('pulsar fuera cierra el panel; pulsar dentro no', async () => {
    const { usuario } = renderizar(ALERTAS)
    const boton = botonCampana()
    await usuario.click(boton)
    await usuario.click(within(panel()).getByRole('heading', { name: 'Alertas de existencias' }))
    expect(boton).toHaveAttribute('aria-expanded', 'true')

    await usuario.click(screen.getByRole('button', { name: 'Fuera' }))
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(panel()).not.toBeVisible()
  })

  it('con teclado, el panel sigue abierto dentro y se cierra al salir con Tab', async () => {
    const { usuario } = renderizar(ALERTAS)
    const boton = botonCampana()
    await usuario.click(boton)

    await usuario.tab()
    expect(within(panel()).getByRole('link')).toHaveFocus()
    expect(boton).toHaveAttribute('aria-expanded', 'true')

    await usuario.tab({ shift: true })
    expect(boton).toHaveFocus()
    expect(boton).toHaveAttribute('aria-expanded', 'true')

    await usuario.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Fuera' })).toHaveFocus()
    expect(boton).toHaveAttribute('aria-expanded', 'false')
  })

  it('elegir una alerta con enlace cierra el panel', async () => {
    const { usuario } = renderizar(ALERTAS)
    await usuario.click(botonCampana())
    await usuario.click(within(panel()).getByRole('link'))
    expect(botonCampana()).toHaveAttribute('aria-expanded', 'false')
  })
})
