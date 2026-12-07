import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BarraFiltros } from './BarraFiltros'

describe('BarraFiltros', () => {
  it('expone un formulario de búsqueda con etiqueta', () => {
    render(
      <BarraFiltros alAplicar={vi.fn()} etiqueta="Filtros de productos">
        <input aria-label="Nombre" />
      </BarraFiltros>,
    )
    expect(screen.getByRole('search', { name: 'Filtros de productos' })).toBeInTheDocument()
  })

  it('aplica los filtros sin recargar la página', async () => {
    const alAplicar = vi.fn()
    render(
      <BarraFiltros alAplicar={alAplicar}>
        <input aria-label="Nombre" />
      </BarraFiltros>,
    )
    const formulario = screen.getByRole('search', { name: 'Filtros' })
    const evento = new Event('submit', { bubbles: true, cancelable: true })
    fireEvent(formulario, evento)
    expect(evento.defaultPrevented).toBe(true)
    expect(alAplicar).toHaveBeenCalledOnce()

    await userEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Nombre' }), 'cemento{Enter}')
    expect(alAplicar).toHaveBeenCalledTimes(3)
  })

  it('muestra Limpiar solo si hay alLimpiar y lo invoca', async () => {
    const alAplicar = vi.fn()
    const alLimpiar = vi.fn()
    const { rerender } = render(
      <BarraFiltros alAplicar={alAplicar}>
        <input aria-label="Nombre" />
      </BarraFiltros>,
    )
    expect(screen.queryByRole('button', { name: 'Limpiar' })).not.toBeInTheDocument()

    rerender(
      <BarraFiltros alAplicar={alAplicar} alLimpiar={alLimpiar}>
        <input aria-label="Nombre" />
      </BarraFiltros>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(alLimpiar).toHaveBeenCalledOnce()
    expect(alAplicar).not.toHaveBeenCalled()
  })
})
