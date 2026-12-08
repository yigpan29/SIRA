import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PestanasFiltro } from './PestanasFiltro'

const OPCIONES = [
  { valor: 'activos', etiqueta: 'Activos' },
  { valor: 'inactivos', etiqueta: 'Inactivos' },
] as const

describe('PestanasFiltro', () => {
  it('marca la pestaña elegida con aria-pressed y avisa al cambiar', async () => {
    const alCambiar = vi.fn()
    render(<PestanasFiltro etiqueta="Estado" opciones={OPCIONES} valor="activos" alCambiar={alCambiar} />)
    const grupo = screen.getByRole('group', { name: 'Estado' })
    expect(within(grupo).getByRole('button', { name: 'Activos' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(grupo).getByRole('button', { name: 'Inactivos' })).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(within(grupo).getByRole('button', { name: 'Inactivos' }))
    expect(alCambiar).toHaveBeenCalledWith('inactivos')
  })

  it('pulsar la pestaña ya elegida no vuelve a consultar', async () => {
    const alCambiar = vi.fn()
    render(<PestanasFiltro etiqueta="Estado" opciones={OPCIONES} valor="activos" alCambiar={alCambiar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Activos' }))
    expect(alCambiar).not.toHaveBeenCalled()
  })
})
