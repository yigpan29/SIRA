import { render, screen } from '@testing-library/react'
import { Package } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { EncabezadoPagina } from './EncabezadoPagina'

describe('EncabezadoPagina', () => {
  it('muestra el título como h1, la descripción y las acciones', () => {
    render(
      <EncabezadoPagina
        titulo="Productos"
        descripcion="Catálogo, existencias y puntos de reorden."
        acciones={<button type="button">Registrar producto</button>}
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Productos' })).toBeInTheDocument()
    expect(screen.getByText('Catálogo, existencias y puntos de reorden.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar producto' })).toBeInTheDocument()
  })

  it('el icono del módulo es decorativo: no cambia el nombre del título', () => {
    const { container } = render(<EncabezadoPagina titulo="Productos" icono={<Package data-testid="icono" />} />)
    const icono = screen.getByTestId('icono')
    expect(icono.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName('Productos')
    expect(container.querySelectorAll('svg')).toHaveLength(1)
  })

  it('sin icono no reserva el espacio del sello', () => {
    const { container } = render(<EncabezadoPagina titulo="Página no encontrada" />)
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
  })
})
