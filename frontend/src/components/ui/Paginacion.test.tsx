import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Paginacion } from './Paginacion'

describe('Paginacion', () => {
  it('muestra la página actual y el total', () => {
    render(<Paginacion pagina={2} totalPaginas={5} alCambiar={vi.fn()} />)
    const nav = screen.getByRole('navigation', { name: 'Paginación' })
    expect(nav).toHaveTextContent('Página 2 de 5')
  })

  it('llama a alCambiar con la página anterior y la siguiente', async () => {
    const alCambiar = vi.fn()
    render(<Paginacion pagina={2} totalPaginas={5} alCambiar={alCambiar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(alCambiar.mock.calls).toEqual([[1], [3]])
  })

  it('bloquea Anterior en la primera página y no cambia de página', async () => {
    const alCambiar = vi.fn()
    render(<Paginacion pagina={1} totalPaginas={3} alCambiar={alCambiar} />)
    const anterior = screen.getByRole('button', { name: 'Anterior' })
    expect(anterior).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: 'Siguiente' })).not.toHaveAttribute('aria-disabled')
    await userEvent.click(anterior)
    expect(alCambiar).not.toHaveBeenCalled()
  })

  it('bloquea Siguiente en la última página y no cambia de página', async () => {
    const alCambiar = vi.fn()
    render(<Paginacion pagina={3} totalPaginas={3} alCambiar={alCambiar} />)
    const siguiente = screen.getByRole('button', { name: 'Siguiente' })
    expect(siguiente).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: 'Anterior' })).not.toHaveAttribute('aria-disabled')
    await userEvent.click(siguiente)
    expect(alCambiar).not.toHaveBeenCalled()
  })

  it('conserva el foco en Siguiente al llegar a la última página', async () => {
    function Envoltorio() {
      const [pagina, setPagina] = useState(1)
      return <Paginacion pagina={pagina} totalPaginas={2} alCambiar={setPagina} />
    }
    render(<Envoltorio />)
    const siguiente = screen.getByRole('button', { name: 'Siguiente' })
    await userEvent.click(siguiente)
    expect(screen.getByRole('navigation', { name: 'Paginación' })).toHaveTextContent('Página 2 de 2')
    expect(siguiente).toHaveAttribute('aria-disabled', 'true')
    expect(siguiente).toHaveFocus()
  })

  it('no se muestra con una sola página', () => {
    const { container } = render(<Paginacion pagina={1} totalPaginas={1} alCambiar={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('con el total, muestra el tramo visible de registros', () => {
    render(
      <Paginacion pagina={3} totalPaginas={3} total={45} porPagina={20} nombres={{ singular: 'producto', plural: 'productos' }} alCambiar={vi.fn()} />,
    )
    expect(screen.getByRole('navigation', { name: 'Paginación' })).toHaveTextContent('41–45 de 45 productos')
  })

  it('ofrece elegir las filas por página y avisa del cambio', async () => {
    const alCambiarPorPagina = vi.fn()
    render(
      <Paginacion pagina={1} totalPaginas={3} total={45} porPagina={20} alCambiar={vi.fn()} alCambiarPorPagina={alCambiarPorPagina} />,
    )
    const selector = screen.getByLabelText('Filas por página')
    expect(selector).toHaveValue('20')
    expect(Array.from((selector as HTMLSelectElement).options).map((o) => o.value)).toEqual(['20', '50', '100'])
    await userEvent.selectOptions(selector, '100')
    expect(alCambiarPorPagina).toHaveBeenCalledWith(100)
  })

  it('con todo en una página sigue ofreciendo volver a menos filas, sin Anterior ni Siguiente', () => {
    render(<Paginacion pagina={1} totalPaginas={1} total={45} porPagina={50} alCambiar={vi.fn()} alCambiarPorPagina={vi.fn()} />)
    expect(screen.getByLabelText('Filas por página')).toHaveValue('50')
    expect(screen.queryByRole('button', { name: 'Siguiente' })).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Paginación' })).toHaveTextContent('45 registros')
  })

  it('no se muestra si todo cabe en una página y no hay más filas que elegir', () => {
    const { container } = render(
      <Paginacion pagina={1} totalPaginas={1} total={12} alCambiar={vi.fn()} alCambiarPorPagina={vi.fn()} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
