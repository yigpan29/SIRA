import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import type { Categoria, UnidadMedida } from '../../types/inventario'
import { CATEGORIA_CEMENTOS, UNIDAD_UNIDAD } from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi } from '../../test/simularApi'
import { GestionCatalogos } from './GestionCatalogos'

function renderizar() {
  const usuario = userEvent.setup()
  render(
    <ProveedorAvisos>
      <GestionCatalogos abierto alCerrar={() => {}} />
    </ProveedorAvisos>,
  )
  return usuario
}

/** Estado del backend simulado: POST agrega, PATCH cambia; GET devuelve lo actual. */
let categorias: Categoria[]
let unidades: UnidadMedida[]

function simularCatalogos(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    'GET /api/v1/categorias': () => respuestaJson(categorias),
    'GET /api/v1/unidades': () => respuestaJson(unidades),
    'POST /api/v1/categorias': (opciones) => {
      const { nombre } = JSON.parse(String(opciones?.body)) as { nombre: string }
      const creada = { id: categorias.length + 1, nombre, activo: true }
      categorias = [...categorias, creada]
      return respuestaJson(creada, 201)
    },
    'POST /api/v1/unidades': (opciones) => {
      const datos = JSON.parse(String(opciones?.body)) as { nombre: string; abreviatura: string }
      const creada = { id: unidades.length + 1, ...datos, activo: true }
      unidades = [...unidades, creada]
      return respuestaJson(creada, 201)
    },
    'PATCH /api/v1/categorias/1': (opciones) => {
      categorias = categorias.map((c) => (c.id === 1 ? { ...c, ...(JSON.parse(String(opciones?.body)) as object) } : c))
      return respuestaJson(categorias[0])
    },
    ...extra,
  })
}

describe('Gestión de categorías y unidades', () => {
  beforeEach(() => {
    categorias = [CATEGORIA_CEMENTOS]
    unidades = [UNIDAD_UNIDAD]
  })

  it('crea una categoría y la muestra en la lista', async () => {
    const espia = simularCatalogos()
    const usuario = renderizar()
    const panel = await screen.findByRole('region', { name: 'Categorías' })
    expect(await within(panel).findByText('Cementos')).toBeInTheDocument()

    // Vacío: no se envía.
    await usuario.click(within(panel).getByRole('button', { name: 'Crear categoría' }))
    expect(within(panel).getByText('Escribe el nombre de la categoría.')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/categorias')).toHaveLength(0)

    await usuario.type(within(panel).getByRole('textbox', { name: 'Nueva categoría' }), '  Pinturas ')
    await usuario.click(within(panel).getByRole('button', { name: 'Crear categoría' }))

    expect(await within(panel).findByText('Pinturas')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/categorias').map((l) => l.cuerpo)).toEqual([{ nombre: 'Pinturas' }])
    expect(within(panel).getByRole('textbox', { name: 'Nueva categoría' })).toHaveValue('')
    expect(screen.getByText('Categoría creada')).toBeInTheDocument()
  })

  it('un 409 de categoría duplicada se muestra junto al campo', async () => {
    simularCatalogos({
      'POST /api/v1/categorias': () => respuestaJson({ detail: 'Ya existe la categoría «Cementos».' }, 409),
    })
    const usuario = renderizar()
    const panel = await screen.findByRole('region', { name: 'Categorías' })
    await usuario.type(within(panel).getByRole('textbox', { name: 'Nueva categoría' }), 'cementos')
    await usuario.click(within(panel).getByRole('button', { name: 'Crear categoría' }))
    expect(await within(panel).findByText('Ya existe la categoría «Cementos».')).toBeInTheDocument()
    expect(within(panel).getByRole('textbox', { name: 'Nueva categoría' })).toHaveAttribute('aria-invalid', 'true')
    expect(within(panel).getByRole('textbox', { name: 'Nueva categoría' })).toHaveValue('cementos')
  })

  it('crea una unidad con nombre y abreviatura', async () => {
    const espia = simularCatalogos()
    const usuario = renderizar()
    await usuario.click(await screen.findByRole('button', { name: 'Unidades de medida' }))
    expect(screen.getByRole('button', { name: 'Unidades de medida' })).toHaveAttribute('aria-pressed', 'true')
    const panel = screen.getByRole('region', { name: 'Unidades de medida' })
    expect(await within(panel).findByText('Unidad (und)')).toBeInTheDocument()

    await usuario.type(within(panel).getByLabelText('Nueva unidad'), 'Galón')
    await usuario.click(within(panel).getByRole('button', { name: 'Crear unidad' }))
    expect(within(panel).getByText('Escribe la abreviatura.')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/unidades')).toHaveLength(0)

    await usuario.type(within(panel).getByLabelText('Abreviatura'), 'gal')
    await usuario.click(within(panel).getByRole('button', { name: 'Crear unidad' }))
    expect(await within(panel).findByText('Galón (gal)')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/unidades').map((l) => l.cuerpo)).toEqual([{ nombre: 'Galón', abreviatura: 'gal' }])
  })

  it('un 409 de unidad duplicada se muestra en una alerta', async () => {
    simularCatalogos({
      'POST /api/v1/unidades': () =>
        respuestaJson({ detail: 'Ya existe una unidad con ese nombre o esa abreviatura.' }, 409),
    })
    const usuario = renderizar()
    await usuario.click(await screen.findByRole('button', { name: 'Unidades de medida' }))
    const panel = screen.getByRole('region', { name: 'Unidades de medida' })
    await usuario.type(within(panel).getByLabelText('Nueva unidad'), 'Unidad')
    await usuario.type(within(panel).getByLabelText('Abreviatura'), 'UND')
    await usuario.click(within(panel).getByRole('button', { name: 'Crear unidad' }))
    expect(await within(panel).findByText('Ya existe una unidad con ese nombre o esa abreviatura.')).toBeInTheDocument()
    expect(within(panel).getByText('No se creó la unidad')).toBeInTheDocument()
  })

  it('desactivar una categoría pide confirmación y envía PATCH {activo:false}', async () => {
    const espia = simularCatalogos()
    const usuario = renderizar()
    const panel = await screen.findByRole('region', { name: 'Categorías' })
    await within(panel).findByText('Cementos')

    await usuario.click(within(panel).getByRole('button', { name: 'Desactivar Cementos' }))
    expect(await screen.findByRole('heading', { name: 'Desactivar Cementos' })).toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/categorias/1')).toHaveLength(0)
    await usuario.click(screen.getByRole('button', { name: 'Desactivar' }))

    expect(await screen.findByText('Categoría desactivada')).toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/categorias/1').map((l) => l.cuerpo)).toEqual([{ activo: false }])
    // Tras recargar, la fila ofrece reactivar.
    expect(await within(panel).findByRole('button', { name: 'Reactivar Cementos' })).toBeInTheDocument()
    expect(within(panel).getByText('Inactivo')).toBeInTheDocument()
  })

  it('cancelar la desactivación no envía nada', async () => {
    const espia = simularCatalogos()
    const usuario = renderizar()
    const panel = await screen.findByRole('region', { name: 'Categorías' })
    await within(panel).findByText('Cementos')
    await usuario.click(within(panel).getByRole('button', { name: 'Desactivar Cementos' }))
    await usuario.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(llamadasA(espia, 'PATCH /api/v1/categorias/1')).toHaveLength(0)
    expect(within(panel).getByRole('button', { name: 'Desactivar Cementos' })).toBeInTheDocument()
  })
})
