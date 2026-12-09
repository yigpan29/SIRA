import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import { facturaResumen } from '../../test/datosFacturas'
import { proveedor } from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi, type TablaApi } from '../../test/simularApi'
import type { FacturaResumen } from '../../types/facturas'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

function renderizar(ruta = '/facturas') {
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

const pagina = <T,>(elementos: T[], extra: Record<string, unknown> = {}) => ({
  elementos,
  total: elementos.length,
  pagina: 1,
  por_pagina: 20,
  total_paginas: 1,
  ...extra,
})

const conFacturas = (elementos: FacturaResumen[], extra: TablaApi = {}): TablaApi => ({
  'GET /api/v1/facturas': () => respuestaJson(pagina(elementos)),
  ...extra,
})

const principal = () => screen.getByRole('main')
/** Espera a que llegue la respuesta y devuelve la fila que contiene ese texto. */
const filaDe = async (texto: string) => (await screen.findByText(texto)).closest('tr')!

describe('Listado de facturas', () => {
  beforeEach(() => {
    document.title = ''
  })

  it('muestra número, fecha, proveedor, productos, total y estado (RF-37)', async () => {
    simularApi(conFacturas([facturaResumen()]))
    renderizar()

    expect(await screen.findByRole('heading', { level: 1, name: 'Facturas' })).toBeInTheDocument()
    const fila = within(await filaDe('A-00123'))
    expect(fila.getByRole('link', { name: 'A-00123' })).toHaveAttribute('href', '/facturas/1')
    expect(fila.getByText('5 de diciembre de 2026')).toBeInTheDocument()
    expect(fila.getByText('Ferretería El Clavo')).toBeInTheDocument()
    expect(fila.getByText('181.90 USD')).toBeInTheDocument()
    expect(fila.getByText('Confirmada')).toBeInTheDocument()
    expect(fila.getByText('Con documento')).toBeInTheDocument()
  })

  it('una factura con líneas excluidas lo dice en el listado (RF-30)', async () => {
    simularApi(conFacturas([facturaResumen({ total_lineas: 3, lineas_incluidas: 2 })]))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })

    const fila = within(await filaDe('A-00123'))
    expect(fila.getByText('2 de 3')).toBeInTheDocument()
    expect(fila.getByText('con líneas excluidas')).toBeInTheDocument()
  })

  it('un dato que la factura no dejó leer se escribe "No legible", nunca como cero', async () => {
    simularApi(conFacturas([facturaResumen({ fecha: null, total: null })]))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })

    expect(within(await filaDe('A-00123')).getAllByText('No legible')).toHaveLength(2)
    expect(within(principal()).queryByText('0.00 USD')).not.toBeInTheDocument()
  })

  it('la búsqueda viaja al backend y queda en la URL (RF-39)', async () => {
    const espia = simularApi(conFacturas([facturaResumen()]))
    const usuario = renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })

    await usuario.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'A-001{Enter}')

    const llamadas = llamadasA(espia, 'GET /api/v1/facturas')
    expect(Object.fromEntries(llamadas[llamadas.length - 1].consulta).busqueda).toBe('A-001')
    expect(within(principal()).getByText('A-001')).toBeInTheDocument()
  })

  it('el rango de fechas se aplica al pulsar, no en cada tecla', async () => {
    const espia = simularApi(conFacturas([facturaResumen()]))
    const usuario = renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })
    const antes = llamadasA(espia, 'GET /api/v1/facturas').length

    await usuario.type(screen.getByLabelText(/^Desde/), '2026-11-01')
    // Escribir todavía no consulta: un rango a medio escribir devolvería otra lista.
    expect(llamadasA(espia, 'GET /api/v1/facturas')).toHaveLength(antes)

    await usuario.click(screen.getByRole('button', { name: 'Aplicar filtros' }))

    const llamadas = llamadasA(espia, 'GET /api/v1/facturas')
    expect(Object.fromEntries(llamadas[llamadas.length - 1].consulta).desde).toBe('2026-11-01')
  })

  it('el filtro por proveedor se consulta y se puede quitar', async () => {
    const espia = simularApi(
      conFacturas([facturaResumen()], {
        'GET /api/v1/proveedores': () => respuestaJson(pagina([proveedor()])),
      }),
    )
    const usuario = renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })

    await screen.findByText('A-00123')
    await usuario.selectOptions(screen.getByLabelText(/^Proveedor/), 'Ferretería El Clavo')

    const llamadas = llamadasA(espia, 'GET /api/v1/facturas')
    expect(Object.fromEntries(llamadas[llamadas.length - 1].consulta).proveedor_id).toBe('7')
    const quitar = screen.getByRole('button', { name: 'Quitar filtro Proveedor: Ferretería El Clavo' })
    await usuario.click(quitar)
    const despues = llamadasA(espia, 'GET /api/v1/facturas')
    expect(Object.fromEntries(despues[despues.length - 1].consulta).proveedor_id).toBeUndefined()
  })

  it('filtrar por un producto se lee de la URL y se dice en la franja de filtros (RF-39)', async () => {
    const espia = simularApi(conFacturas([facturaResumen()]))
    renderizar('/facturas?producto_id=7')
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })

    expect(Object.fromEntries(llamadasA(espia, 'GET /api/v1/facturas')[0].consulta).producto_id).toBe('7')
    expect(
      await screen.findByRole('button', { name: 'Quitar filtro Producto: n.º 7' }),
    ).toBeInTheDocument()
  })

  it('sin facturas registradas dirige a Entradas, donde se registran', async () => {
    simularApi(conFacturas([]))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })

    expect(await within(principal()).findByText('Todavía no hay facturas registradas')).toBeInTheDocument()
    expect(within(principal()).getByRole('link', { name: 'Entradas de inventario' })).toHaveAttribute(
      'href',
      '/entradas',
    )
  })

  it('sin coincidencias ofrece limpiar los filtros', async () => {
    simularApi(conFacturas([]))
    const usuario = renderizar('/facturas?busqueda=no-existe')
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })

    const vacio = await within(principal()).findByText('Ninguna factura coincide con los filtros')
    // El botón del propio estado vacío, no el de la franja de filtros aplicados.
    await usuario.click(within(vacio.parentElement!).getByRole('button', { name: 'Limpiar filtros' }))
    expect(await within(principal()).findByText('Todavía no hay facturas registradas')).toBeInTheDocument()
  })
})
