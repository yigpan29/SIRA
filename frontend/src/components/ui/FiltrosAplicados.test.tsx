import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FiltrosAplicados } from './FiltrosAplicados'

const NOMBRES = { singular: 'producto', plural: 'productos' }

describe('FiltrosAplicados', () => {
  it('muestra el total en singular o plural', () => {
    const { rerender } = render(<FiltrosAplicados total={1} nombres={NOMBRES} filtros={[]} hayFiltros={false} alLimpiar={vi.fn()} />)
    expect(screen.getByText('producto').parentElement).toHaveTextContent('1 producto')
    rerender(<FiltrosAplicados total={0} nombres={NOMBRES} filtros={[]} hayFiltros={false} alLimpiar={vi.fn()} />)
    expect(screen.getByText('productos').parentElement).toHaveTextContent('0 productos')
    rerender(<FiltrosAplicados total={null} nombres={NOMBRES} filtros={[]} hayFiltros={false} alLimpiar={vi.fn()} />)
    expect(screen.queryByText(/productos?/)).not.toBeInTheDocument()
  })

  it('cada filtro se quita con su ✕ y "Limpiar filtros" los quita todos', async () => {
    const quitarCategoria = vi.fn()
    const alLimpiar = vi.fn()
    render(
      <FiltrosAplicados
        total={3}
        nombres={NOMBRES}
        filtros={[
          { clave: 'busqueda', nombre: 'Búsqueda', valor: 'gris', alQuitar: vi.fn() },
          { clave: 'categoria', nombre: 'Categoría', valor: 'Cementos', alQuitar: quitarCategoria },
        ]}
        hayFiltros
        alLimpiar={alLimpiar}
      />,
    )
    const lista = screen.getByRole('list', { name: 'Filtros aplicados' })
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar filtro Categoría: Cementos' }))
    expect(quitarCategoria).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(alLimpiar).toHaveBeenCalledOnce()
  })

  it('sin nada que limpiar no muestra la lista ni el botón', () => {
    render(<FiltrosAplicados total={3} nombres={NOMBRES} filtros={[]} hayFiltros={false} alLimpiar={vi.fn()} />)
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
  })
})
