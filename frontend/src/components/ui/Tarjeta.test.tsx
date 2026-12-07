import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Tarjeta } from './Tarjeta'

describe('Tarjeta', () => {
  it('con título es una región con nombre, cabecera, acciones y pie', () => {
    render(
      <Tarjeta
        titulo="Movimientos recientes"
        descripcion="Últimas entradas confirmadas."
        acciones={<button type="button">Ver todos</button>}
        pie="Actualizado al cargar la página."
      >
        <p>Contenido</p>
      </Tarjeta>,
    )
    const region = screen.getByRole('region', { name: 'Movimientos recientes' })
    expect(screen.getByRole('heading', { level: 2, name: 'Movimientos recientes' })).toBeInTheDocument()
    expect(region).toHaveTextContent('Últimas entradas confirmadas.')
    expect(screen.getByRole('button', { name: 'Ver todos' })).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Actualizado al cargar la página.')
    expect(region).toHaveTextContent('Contenido')
  })

  it('admite el título como h3 dentro de otra sección', () => {
    render(
      <Tarjeta titulo="Detalle" nivelTitulo={3}>
        <p>Contenido</p>
      </Tarjeta>,
    )
    expect(screen.getByRole('heading', { level: 3, name: 'Detalle' })).toBeInTheDocument()
  })

  it('sin título no crea cabecera ni región con nombre', () => {
    const { container } = render(
      <Tarjeta>
        <p>Contenido</p>
      </Tarjeta>,
    )
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(container.querySelector('section')).not.toHaveAttribute('aria-labelledby')
  })
})
