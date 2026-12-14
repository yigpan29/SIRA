import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { AlertaExistencias, Alertas } from '../../types/alertas'
import { Campana, MAXIMO_CONTADOR } from './Campana'

const UNIDAD = { id: 1, nombre: 'unidad', abreviatura: 'und', activo: true }

/** Alerta crítica: agotado. Los datos llegan del backend; aquí no se calcula el nivel. */
const AGOTADO: AlertaExistencias = {
  producto_id: 1,
  codigo_interno: 'CEM-425',
  nombre: 'Cemento gris 42,5 kg',
  unidad_base: UNIDAD,
  existencias: '0.0000',
  punto_reorden: '20.0000',
  faltante: '20.0000',
  estado: 'AGOTADO',
  nivel: 'CRITICA',
}

/** Alerta de advertencia: en el punto de reorden o por debajo, con existencias. */
const POR_REABASTECER: AlertaExistencias = {
  producto_id: 2,
  codigo_interno: 'ARE-FIN',
  nombre: 'Arena fina',
  unidad_base: UNIDAD,
  existencias: '15.0000',
  punto_reorden: '20.0000',
  faltante: '5.0000',
  estado: 'REABASTECER',
  nivel: 'ADVERTENCIA',
}

const ALERTAS: Alertas = {
  total: 2,
  criticas: 1,
  advertencias: 1,
  alertas: [AGOTADO, POR_REABASTECER],
}

const SIN_ALERTAS: Alertas = { total: 0, criticas: 0, advertencias: 0, alertas: [] }

function renderizar(alertas: Alertas | null) {
  const usuario = userEvent.setup()
  const resultado = render(
    <MemoryRouter>
      <button type="button">Fuera</button>
      <Campana alertas={alertas} />
    </MemoryRouter>,
  )
  return { usuario, ...resultado }
}

/** Muchas alertas del mismo nivel, para el contador: la lista viene recortada por el backend. */
function muchas(cantidad: number, nivel: AlertaExistencias['nivel']): Alertas {
  return {
    total: cantidad,
    criticas: nivel === 'CRITICA' ? cantidad : 0,
    advertencias: nivel === 'ADVERTENCIA' ? cantidad : 0,
    alertas: [nivel === 'CRITICA' ? AGOTADO : POR_REABASTECER],
  }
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
    expect(
      within(panel()).getByRole('heading', { name: 'Alertas de existencias' }),
    ).toBeInTheDocument()
    expect(panel()).toHaveTextContent(/No se pudieron consultar las alertas/)
    expect(within(panel()).queryByRole('list')).not.toBeInTheDocument()
  })

  it('sin alertas vigentes indica que ningún producto requiere atención', async () => {
    const { usuario, container } = renderizar(SIN_ALERTAS)
    expect(botonCampana()).toHaveAccessibleName('Alertas de existencias')
    expect(container.querySelector('.contador')).toBeNull()

    await usuario.click(botonCampana())
    expect(
      within(panel()).getByText(
        'Ningún producto está agotado ni por debajo de su punto de reorden.',
      ),
    ).toBeVisible()
    expect(within(panel()).queryByRole('list')).not.toBeInTheDocument()
  })

  it('con alertas muestra el contador y cada producto con su nivel y su faltante', async () => {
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
    // Agotado: no se dice "0 und", se dice que no hay existencias.
    expect(elementos[0]).toHaveTextContent('Sin existencias · punto de reorden 20 und')
    expect(within(elementos[0]).getByText('Crítica')).toBeInTheDocument()
    expect(elementos[1]).toHaveTextContent('15 und · faltan 5 und para el punto de reorden')
    expect(within(elementos[1]).getByText('Advertencia')).toBeInTheDocument()
  })

  it('cada alerta enlaza con la ficha de su producto', async () => {
    const { usuario } = renderizar(ALERTAS)
    await usuario.click(botonCampana())
    const elementos = within(panel()).getAllByRole('listitem')
    expect(within(elementos[0]).getByRole('link')).toHaveAttribute('href', '/productos/1')
    expect(within(elementos[1]).getByRole('link')).toHaveAttribute('href', '/productos/2')
  })

  it('el pie dice cuántas se muestran y lleva a los listados filtrados', async () => {
    const { usuario } = renderizar({ ...ALERTAS, total: 7, criticas: 4, advertencias: 3 })
    expect(botonCampana()).toHaveAccessibleName('Alertas de existencias: 7 vigentes')

    await usuario.click(botonCampana())
    expect(panel()).toHaveTextContent('Se muestran las 2 más urgentes de 7.')
    expect(within(panel()).getByRole('link', { name: /los 4 agotados/ })).toHaveAttribute(
      'href',
      '/productos?existencias=AGOTADO',
    )
    expect(within(panel()).getByRole('link', { name: /los 3 por reabastecer/ })).toHaveAttribute(
      'href',
      '/productos?existencias=REABASTECER',
    )
  })

  it('usa el singular con una sola alerta', () => {
    renderizar({ total: 1, criticas: 1, advertencias: 0, alertas: [AGOTADO] })
    expect(botonCampana()).toHaveAccessibleName('Alertas de existencias: 1 vigente')
  })

  it(`limita el contador visible a ${MAXIMO_CONTADOR}+ pero anuncia la cantidad real`, () => {
    const { container } = renderizar(muchas(150, 'ADVERTENCIA'))
    expect(container.querySelector('.contador')).toHaveTextContent('99+')
    expect(botonCampana()).toHaveAccessibleName('Alertas de existencias: 150 vigentes')
  })

  it('muestra exactamente 99 sin el signo +', () => {
    const { container } = renderizar(muchas(MAXIMO_CONTADOR, 'CRITICA'))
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
    expect(within(panel()).getAllByRole('link')[0]).toHaveFocus()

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
    expect(within(panel()).getAllByRole('link')[0]).toHaveFocus()
    expect(boton).toHaveAttribute('aria-expanded', 'true')

    await usuario.tab({ shift: true })
    expect(boton).toHaveFocus()
    expect(boton).toHaveAttribute('aria-expanded', 'true')

    await usuario.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Fuera' })).toHaveFocus()
    expect(boton).toHaveAttribute('aria-expanded', 'false')
  })

  it('elegir una alerta cierra el panel', async () => {
    const { usuario } = renderizar(ALERTAS)
    await usuario.click(botonCampana())
    await usuario.click(within(panel()).getAllByRole('link')[0])
    expect(botonCampana()).toHaveAttribute('aria-expanded', 'false')
  })
})
