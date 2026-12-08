import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import type { Proveedor } from '../../types/inventario'
import { pagina, proveedor } from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi } from '../../test/simularApi'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

const EL_CLAVO = proveedor()
const ISTMO = proveedor({
  id: 8,
  nombre_comercial: 'Pinturas del Istmo',
  ruc: null,
  telefono: null,
  correo: null,
  direccion: null,
  activo: false,
})

function renderizarEn(ruta = '/proveedores') {
  const usuario = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <RutasApp />
        </ProveedorSesion>
      </ProveedorAvisos>
    </MemoryRouter>,
  )
  return usuario
}

/** GET /proveedores devuelve la lista actual (puede cambiar entre consultas). */
function simularProveedores(lista: () => Proveedor[], extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ 'GET /api/v1/proveedores': () => respuestaJson(pagina(lista())), ...extra })
}

const filaDe = (nombre: string) => screen.getByText(nombre).closest('tr')!
const pestanas = () => screen.getByRole('group', { name: 'Estado de los proveedores' })
const ultimaConsulta = (espia: ReturnType<typeof simularApi>) =>
  Object.fromEntries(llamadasA(espia, 'GET /api/v1/proveedores').at(-1)!.consulta)
const total = (texto: string) => screen.findByText((_, elemento) => elemento?.tagName === 'P' && elemento.textContent === texto)

describe('Página de proveedores', () => {
  beforeEach(() => {
    document.title = ''
  })

  it('lista los proveedores con RUC, contacto y estado', async () => {
    const espia = simularProveedores(() => [EL_CLAVO, ISTMO])
    renderizarEn()
    expect(await screen.findByRole('table', { name: 'Proveedores' })).toBeInTheDocument()
    expect(await total('2 proveedores')).toBeInTheDocument()

    const clavo = filaDe('Ferretería El Clavo')
    expect(within(clavo).getByText('8-123-456')).toBeInTheDocument()
    expect(within(clavo).getByRole('link', { name: '6000-0000' })).toHaveAttribute('href', 'tel:6000-0000')
    expect(within(clavo).getByRole('link', { name: 'ventas@elclavo.test' })).toHaveAttribute('href', 'mailto:ventas@elclavo.test')
    expect(within(clavo).getByText('Activo')).toBeInTheDocument()

    const istmo = filaDe('Pinturas del Istmo')
    expect(within(istmo).getByText('Sin RUC')).toBeInTheDocument()
    expect(within(istmo).getByText('Sin datos de contacto')).toBeInTheDocument()
    expect(within(istmo).getByText('Inactivo')).toBeInTheDocument()
    expect(within(istmo).getByRole('button', { name: 'Reactivar Pinturas del Istmo' })).toBeInTheDocument()
    // El registro desactivado se distingue también por el fondo de la fila.
    expect(istmo).toHaveClass('atenuada')
    expect(clavo).not.toHaveClass('atenuada')

    // Por defecto, solo activos.
    expect(Object.fromEntries(llamadasA(espia, 'GET /api/v1/proveedores')[0].consulta)).toEqual({
      activo: 'true',
      pagina: '1',
      por_pagina: '20',
    })
    expect(document.title).toBe('Proveedores | SIRA')
  })

  it('la búsqueda por nombre o RUC se aplica sola y las pestañas filtran por estado', async () => {
    const espia = simularProveedores(() => [])
    const usuario = renderizarEn()
    await screen.findByText('No hay proveedores activos')
    const barra = screen.getByRole('search', { name: 'Buscar proveedores' })

    await usuario.type(within(barra).getByLabelText('Buscar'), '  8-123  ')
    await waitFor(() => expect(ultimaConsulta(espia)).toEqual({ busqueda: '8-123', activo: 'true', pagina: '1', por_pagina: '20' }))
    await usuario.click(within(pestanas()).getByRole('button', { name: 'Inactivos' }))
    await screen.findByText('Ningún proveedor coincide con la búsqueda')
    expect(ultimaConsulta(espia)).toEqual({ busqueda: '8-123', activo: 'false', pagina: '1', por_pagina: '20' })
    expect(screen.getByRole('button', { name: 'Quitar filtro Búsqueda: 8-123' })).toBeInTheDocument()

    await usuario.click(within(pestanas()).getByRole('button', { name: 'Todos' }))
    await waitFor(() => expect(ultimaConsulta(espia)).toEqual({ busqueda: '8-123', pagina: '1', por_pagina: '20' }))
    expect(within(pestanas()).getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')

    await usuario.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0])
    await screen.findByText('No hay proveedores activos')
    expect(within(barra).getByLabelText('Buscar')).toHaveValue('')
    expect(ultimaConsulta(espia)).toEqual({ activo: 'true', pagina: '1', por_pagina: '20' })
  })

  it('ordena por nombre o por RUC desde los encabezados', async () => {
    const espia = simularProveedores(() => [EL_CLAVO])
    const usuario = renderizarEn()
    await screen.findByText('Ferretería El Clavo')
    expect(screen.getByRole('columnheader', { name: /Proveedor/ })).toHaveAttribute('aria-sort', 'ascending')

    await usuario.click(screen.getByRole('button', { name: 'RUC' }))
    await waitFor(() => expect(ultimaConsulta(espia).orden).toBe('ruc'))
    await usuario.click(screen.getByRole('button', { name: 'Proveedor' }))
    await waitFor(() => expect(ultimaConsulta(espia).orden).toBe('nombre'))
    await usuario.click(screen.getByRole('button', { name: 'Proveedor' }))
    await waitFor(() => expect(ultimaConsulta(espia).orden).toBe('-nombre'))
    expect(screen.getByRole('columnheader', { name: /Proveedor/ })).toHaveAttribute('aria-sort', 'descending')
    expect(screen.getByRole('columnheader', { name: 'Contacto' })).not.toHaveAttribute('aria-sort')
  })

  it('la vista de inactivos sin registros lo dice sin culpar a la búsqueda', async () => {
    simularProveedores(() => [])
    renderizarEn('/proveedores?estado=inactivos')
    expect(await screen.findByText('No hay proveedores desactivados')).toBeInTheDocument()
  })

  it('el alta valida en el navegador y envía los opcionales vacíos como null', async () => {
    let lista: Proveedor[] = []
    const nuevo = proveedor({ id: 9, nombre_comercial: 'Maderas Chiriquí', ruc: null, telefono: null, direccion: null, correo: 'pedidos@maderas.test' })
    const espia = simularProveedores(() => lista, {
      'POST /api/v1/proveedores': () => {
        lista = [nuevo]
        return respuestaJson(nuevo, 201)
      },
    })
    const usuario = renderizarEn()
    await screen.findByText('No hay proveedores activos')
    await usuario.click(screen.getAllByRole('button', { name: 'Registrar proveedor' })[0])
    const formulario = await screen.findByRole('form', { name: 'Datos del proveedor' })
    const enviar = within(formulario).getByRole('button', { name: 'Registrar proveedor' })

    await usuario.click(enviar)
    expect(within(formulario).getByText('Escribe el nombre comercial.')).toBeInTheDocument()
    expect(within(formulario).getByLabelText('Nombre comercial')).toHaveFocus()

    await usuario.type(within(formulario).getByLabelText('Nombre comercial'), '  Maderas Chiriquí ')
    await usuario.type(within(formulario).getByLabelText(/^Correo/), 'pedidos@maderas')
    await usuario.click(enviar)
    expect(within(formulario).getByText('Escribe un correo válido, por ejemplo ventas@proveedor.com.')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/proveedores')).toHaveLength(0)

    await usuario.type(within(formulario).getByLabelText(/^Correo/), '.test')
    await usuario.click(enviar)

    expect(await screen.findByText('Proveedor registrado')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/proveedores').map((l) => l.cuerpo)).toEqual([
      { nombre_comercial: 'Maderas Chiriquí', ruc: null, telefono: null, correo: 'pedidos@maderas.test', direccion: null },
    ])
    expect(await screen.findByRole('cell', { name: 'Maderas Chiriquí' })).toBeInTheDocument()
    expect(await total('1 proveedor')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Datos del proveedor' })).not.toBeInTheDocument()
  })

  it('la edición parte de los datos actuales y envía PATCH al proveedor', async () => {
    const espia = simularProveedores(() => [EL_CLAVO], {
      'PATCH /api/v1/proveedores/7': () => respuestaJson({ ...EL_CLAVO, telefono: '6111-2222' }),
    })
    const usuario = renderizarEn()
    await screen.findByText('Ferretería El Clavo')
    await usuario.click(screen.getByRole('button', { name: 'Editar Ferretería El Clavo' }))
    const formulario = await screen.findByRole('form', { name: 'Datos del proveedor' })
    expect(screen.getByRole('heading', { name: 'Editar proveedor' })).toBeInTheDocument()
    expect(within(formulario).getByLabelText('Nombre comercial')).toHaveValue('Ferretería El Clavo')
    expect(within(formulario).getByLabelText(/^RUC/)).toHaveValue('8-123-456')

    const telefono = within(formulario).getByLabelText(/^Teléfono/)
    await usuario.clear(telefono)
    await usuario.type(telefono, '6111-2222')
    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Cambios guardados')).toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/proveedores/7').map((l) => l.cuerpo)).toEqual([
      {
        nombre_comercial: 'Ferretería El Clavo',
        ruc: '8-123-456',
        telefono: '6111-2222',
        correo: 'ventas@elclavo.test',
        direccion: 'Calle 50, Ciudad de Panamá',
      },
    ])
    expect(llamadasA(espia, 'POST /api/v1/proveedores')).toHaveLength(0)
  })

  it('un 409 del backend (RUC repetido) se muestra en el formulario', async () => {
    simularProveedores(() => [], {
      'POST /api/v1/proveedores': () => respuestaJson({ detail: 'Ya existe un proveedor con el RUC «8-123-456».' }, 409),
    })
    const usuario = renderizarEn()
    await screen.findByText('No hay proveedores activos')
    await usuario.click(screen.getAllByRole('button', { name: 'Registrar proveedor' })[0])
    const formulario = await screen.findByRole('form', { name: 'Datos del proveedor' })
    await usuario.type(within(formulario).getByLabelText('Nombre comercial'), 'Otro')
    await usuario.type(within(formulario).getByLabelText(/^RUC/), '8-123-456')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar proveedor' }))
    expect(await within(formulario).findByText('Ya existe un proveedor con el RUC «8-123-456».')).toBeInTheDocument()
  })

  it('desactivar pide confirmación y envía PATCH {activo:false}', async () => {
    let lista = [EL_CLAVO]
    const espia = simularProveedores(() => lista, {
      'PATCH /api/v1/proveedores/7': () => {
        lista = [{ ...EL_CLAVO, activo: false }]
        return respuestaJson(lista[0])
      },
    })
    const usuario = renderizarEn('/proveedores?estado=todos')
    await screen.findByText('Ferretería El Clavo')

    await usuario.click(screen.getByRole('button', { name: 'Desactivar Ferretería El Clavo' }))
    expect(await screen.findByRole('heading', { name: 'Desactivar proveedor' })).toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/proveedores/7')).toHaveLength(0)
    await usuario.click(screen.getByRole('button', { name: 'Desactivar proveedor' }))

    expect(await screen.findByText('Proveedor desactivado')).toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/proveedores/7').map((l) => l.cuerpo)).toEqual([{ activo: false }])
    expect(await screen.findByRole('button', { name: 'Reactivar Ferretería El Clavo' })).toBeInTheDocument()
  })

  it('el enlace "Productos" abre el listado filtrado por el proveedor, activos e inactivos', async () => {
    simularProveedores(() => [EL_CLAVO])
    renderizarEn()
    const enlace = await screen.findByRole('link', { name: 'Ver productos de Ferretería El Clavo' })
    expect(enlace).toHaveTextContent('Productos')
    expect(enlace).toHaveAttribute('href', '/productos?proveedor=7&estado=todos')
  })

  it('no lista productos ni facturas del proveedor (PRD §5.4)', async () => {
    const espia = simularProveedores(() => [EL_CLAVO])
    renderizarEn()
    await screen.findByText('Ferretería El Clavo')
    const principal = screen.getByRole('main')
    expect(within(principal).getAllByRole('table')).toHaveLength(1)
    expect(within(principal).getAllByRole('columnheader').map((c) => c.textContent?.trim())).toEqual([
      'Proveedor',
      'RUC',
      'Contacto',
      'Estado',
      'Acciones',
    ])
    const rutas = espia.mock.calls.map(([entrada]) => String(entrada))
    expect(rutas.some((r) => r.startsWith('/api/v1/productos'))).toBe(false)
    expect(rutas.some((r) => r.startsWith('/api/v1/facturas'))).toBe(false)
  })
})
