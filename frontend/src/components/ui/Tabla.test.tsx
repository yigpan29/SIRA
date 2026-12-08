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

  it('los encabezados ordenables son botones y aria-sort dice el sentido', async () => {
    const alOrdenar = vi.fn()
    const ordenables: ColumnaTabla<Fila>[] = [
      { ...columnas[0], orden: 'nombre' },
      { ...columnas[1], orden: 'existencias' },
      { clave: 'acciones', encabezado: 'Acciones', celda: () => null },
    ]
    render(
      <Tabla
        titulo="Productos"
        columnas={ordenables}
        filas={[]}
        claveFila={(f) => f.id}
        vacio={vacio}
        orden={{ campo: 'existencias', descendente: true }}
        alOrdenar={alOrdenar}
      />,
    )
    const [nombre, existencias, acciones] = screen.getAllByRole('columnheader')
    expect(nombre).toHaveAttribute('aria-sort', 'none')
    expect(existencias).toHaveAttribute('aria-sort', 'descending')
    expect(acciones).not.toHaveAttribute('aria-sort')
    expect(within(acciones).queryByRole('button')).not.toBeInTheDocument()

    await userEvent.click(within(nombre).getByRole('button', { name: 'Nombre' }))
    expect(alOrdenar).toHaveBeenCalledWith('nombre')
  })

  it('sin alOrdenar, los encabezados son texto aunque la columna tenga orden', () => {
    render(
      <Tabla titulo="Productos" columnas={[{ ...columnas[0], orden: 'nombre' }]} filas={[]} claveFila={(f) => f.id} vacio={vacio} />,
    )
    expect(screen.queryByRole('button', { name: 'Nombre' })).not.toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Nombre' })).not.toHaveAttribute('aria-sort')
  })

  it('atenúa las filas indicadas, oculta columnas secundarias en pantallas estrechas y pinta pestañas, franja y pie', () => {
    const filas: Fila[] = [
      { id: 1, nombre: 'Cemento gris', existencias: '12' },
      { id: 2, nombre: 'Cal', existencias: '0' },
    ]
    render(
      <Tabla
        titulo="Productos"
        columnas={[columnas[0], { ...columnas[1], prioridad: 'secundaria' }]}
        filas={filas}
        claveFila={(f) => f.id}
        vacio={vacio}
        filaAtenuada={(f) => f.id === 2}
        pestanas={<div>Pestañas</div>}
        barra={<p>2 productos</p>}
        pie={<p>Pie</p>}
      />,
    )
    expect(screen.getByRole('cell', { name: 'Cal' }).closest('tr')).toHaveClass('atenuada')
    expect(screen.getByRole('cell', { name: 'Cemento gris' }).closest('tr')).not.toHaveClass('atenuada')
    expect(screen.getByRole('columnheader', { name: 'Existencias' })).toHaveClass('secundaria')
    expect(screen.getByText('Pestañas')).toBeInTheDocument()
    expect(screen.getByText('2 productos')).toBeInTheDocument()
    expect(screen.getByText('Pie')).toBeInTheDocument()
  })
})
