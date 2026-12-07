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
})
