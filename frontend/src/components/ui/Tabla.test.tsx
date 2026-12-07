import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Tabla, type ColumnaTabla } from './Tabla'

interface Fila {
  id: number
  nombre: string
  existencias: string
}

const columnas: ColumnaTabla<Fila>[] = [
  { clave: 'nombre', encabezado: 'Nombre', celda: (fila) => fila.nombre },
  { clave: 'existencias', encabezado: 'Existencias', celda: (fila) => fila.existencias, alineacion: 'fin' },
]

const vacio = { titulo: 'Sin productos', descripcion: 'Registre el primer producto.' }

describe('Tabla', () => {
  it('muestra título, encabezados y filas', () => {
    const filas: Fila[] = [
      { id: 1, nombre: 'Cemento gris', existencias: '12' },
      { id: 2, nombre: 'Arena fina', existencias: '0' },
    ]
    render(<Tabla titulo="Productos" columnas={columnas} filas={filas} claveFila={(f) => f.id} vacio={vacio} />)

    const tabla = screen.getByRole('table', { name: 'Productos' })
    expect(screen.getByRole('region', { name: 'Productos' })).toHaveAttribute('tabindex', '0')
    const encabezados = within(tabla).getAllByRole('columnheader')
    expect(encabezados.map((th) => th.textContent)).toEqual(['Nombre', 'Existencias'])
    expect(encabezados[0]).toHaveAttribute('scope', 'col')
    expect(within(tabla).getAllByRole('row')).toHaveLength(3)
    expect(within(tabla).getByRole('cell', { name: 'Cemento gris' })).toBeInTheDocument()
    expect(within(tabla).getByRole('cell', { name: '12' })).toHaveClass('fin')
  })

  it('oculta visualmente el título si se indica', () => {
    render(
      <Tabla titulo="Productos" tituloVisible={false} columnas={columnas} filas={[]} claveFila={(f) => f.id} vacio={vacio} />,
    )
    expect(screen.getByText('Productos', { selector: 'caption' })).toHaveClass('solo-lectores')
  })

  it('muestra el indicador de carga manteniendo los encabezados', () => {
    render(<Tabla titulo="Productos" columnas={columnas} filas={[]} claveFila={(f) => f.id} cargando vacio={vacio} />)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
    expect(screen.queryByText('Sin productos')).not.toBeInTheDocument()
  })

  it('muestra el estado vacío cuando no hay filas', () => {
    render(<Tabla titulo="Productos" columnas={columnas} filas={[]} claveFila={(f) => f.id} vacio={vacio} />)
    expect(screen.getByRole('heading', { name: 'Sin productos' })).toBeInTheDocument()
    expect(screen.getByText('Registre el primer producto.')).toBeInTheDocument()
  })

  it('muestra el error y permite reintentar', async () => {
    const alReintentar = vi.fn()
    render(
      <Tabla
        titulo="Productos"
        columnas={columnas}
        filas={[]}
        claveFila={(f) => f.id}
        error="No se pudieron cargar los productos."
        alReintentar={alReintentar}
        vacio={vacio}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar los productos.')
    expect(screen.queryByText('Sin productos')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(alReintentar).toHaveBeenCalledOnce()
  })

  it('no ofrece reintentar sin alReintentar', () => {
    render(
      <Tabla titulo="Productos" columnas={columnas} filas={[]} claveFila={(f) => f.id} error="Error" vacio={vacio} />,
    )
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
  })
})
