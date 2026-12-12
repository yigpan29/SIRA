import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import { productoCandidato } from '../../test/datosEntradas'
import { facturaDetalle, lineaFactura } from '../../test/datosFacturas'
import { respuestaJson } from '../../test/simularSalud'
import { simularApi, type TablaApi } from '../../test/simularApi'
import type { FacturaDetalle } from '../../types/facturas'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

function renderizar(ruta = '/facturas/1') {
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

const conFactura = (factura: FacturaDetalle, extra: TablaApi = {}): TablaApi => ({
  'GET /api/v1/facturas/1': () => respuestaJson(factura),
  ...extra,
})

const principal = () => screen.getByRole('main')
const filaDe = async (texto: string | RegExp) => (await screen.findByText(texto)).closest('tr')!
const valorDe = (rotulo: string) =>
  within(principal()).getByText(rotulo).parentElement!.querySelector('dd')!.textContent

describe('Detalle de una factura registrada', () => {
  it('muestra los datos del documento y lo que entró al inventario (RF-37)', async () => {
    simularApi(conFactura(facturaDetalle()))
    renderizar()

    expect(await screen.findByRole('heading', { level: 1, name: 'Factura A-00123' })).toBeInTheDocument()
    expect(valorDe('Proveedor')).toContain('Ferretería El Clavo')
    expect(valorDe('N.º de factura')).toContain('A-00123')
    expect(valorDe('Fecha')).toBe('5 de diciembre de 2026')
    expect(valorDe('Total')).toBe('$181.90')
    expect(valorDe('Suma de las líneas incluidas')).toBe('$170.00')
    expect(valorDe('Subtotal menos líneas')).toBe('$0.00')
    expect(within(principal()).getByText('Confirmada')).toBeInTheDocument()

    const fila = within(await filaDe(/^Cemento gris 42.5 kg/))
    expect(fila.getByRole('link', { name: /CEM-001/ })).toHaveAttribute('href', '/productos/3')
    // Con factor 1, lo que dice la factura y lo que entró al inventario coinciden: las
    // dos columnas están, y por eso el texto aparece dos veces (RN-05).
    expect(fila.getAllByText('20 sco')).toHaveLength(2)
    // Costo unitario de la factura y costo neto por unidad base: iguales con factor 1
    // y sin descuento (RN-12).
    expect(fila.getAllByText('$8.50')).toHaveLength(2)
    expect(fila.getByText('Costo normal')).toBeInTheDocument()
  })

  it('el documento original se puede ver y descargar, servido con sesión (RF-38, CP-18)', async () => {
    simularApi(conFactura(facturaDetalle()))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Factura A-00123' })

    const incrustado = principal().querySelector('object')!
    expect(incrustado).toHaveAttribute('data', '/api/v1/facturas/1/archivo#toolbar=0&navpanes=0&view=FitH')
    expect(within(principal()).getByRole('link', { name: 'Descargar' })).toHaveAttribute(
      'href',
      '/api/v1/facturas/1/archivo?descargar=1',
    )
  })

  it('una factura sin adjunto lo dice, en vez de dejar un hueco (RF-38)', async () => {
    simularApi(conFactura(facturaDetalle({ archivo: null, origen_entrada: 'MANUAL' })))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Factura A-00123' })

    expect(within(principal()).getByText(/no tiene ningún documento adjunto/)).toBeInTheDocument()
    expect(within(principal()).getByText(/Los datos se escribieron a mano/)).toBeInTheDocument()
  })

  it('una línea excluida se distingue y no suma al inventario (RF-30)', async () => {
    simularApi(
      conFactura(
        facturaDetalle({
          lineas: [
            lineaFactura(),
            lineaFactura({
              id: 2,
              orden: 2,
              descripcion: 'Arena fina m3',
              producto: productoCandidato({ id: 5, codigo_interno: 'ARE-001', nombre: 'Arena fina' }),
              incluido: false,
              cantidad_base: null,
              costo_neto: null,
              tipo_costo: null,
            }),
          ],
        }),
      ),
    )
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Factura A-00123' })

    const fila = within(await filaDe(/^Arena fina m3/))
    expect(fila.getByText('Excluida: no movió existencias ni costos')).toBeInTheDocument()
    expect(fila.getByText('Nada')).toBeInTheDocument()
    expect(fila.getByText('No se registró')).toBeInTheDocument()
    // La línea incluida sí dice qué entró.
    expect(within(await filaDe(/^Cemento gris 42.5 kg/)).getAllByText('20 sco')).toHaveLength(2)
  })

  it('una factura cancelada dice que no movió inventario (RF-34)', async () => {
    simularApi(conFactura(facturaDetalle({ estado: 'CANCELADA', motivo: 'La mercancía no llegó' })))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Factura A-00123' })

    expect(within(principal()).getByText('Cancelada')).toBeInTheDocument()
    expect(
      within(principal()).getByText('La entrada se descartó: este documento no movió inventario.'),
    ).toBeInTheDocument()
    expect(within(principal()).getByText('La mercancía no llegó')).toBeInTheDocument()
  })

  it('enlaza con la entrada que la registró', async () => {
    simularApi(conFactura(facturaDetalle({ entrada_id: 9 })))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Factura A-00123' })

    expect(screen.getByRole('link', { name: 'Ver la entrada' })).toHaveAttribute('href', '/entradas/9')
  })

  it('una factura que no existe lo dice y ofrece volver al listado', async () => {
    simularApi({ 'GET /api/v1/facturas/1': () => respuestaJson({ detail: 'La factura no existe.' }, 404) })
    renderizar()

    expect(await screen.findByText('Esta factura no existe')).toBeInTheDocument()
    expect(within(principal()).getByRole('link', { name: 'Ir a las facturas' })).toHaveAttribute(
      'href',
      '/facturas',
    )
  })

  it('vuelve al listado tal como se dejó', async () => {
    simularApi({
      'GET /api/v1/facturas': () => respuestaJson({ elementos: [], total: 0, pagina: 1, por_pagina: 20, total_paginas: 1 }),
      'GET /api/v1/facturas/1': () => respuestaJson(facturaDetalle()),
    })
    renderizar('/facturas?busqueda=A-001')
    const usuario = userEvent.setup()
    await screen.findByRole('heading', { level: 1, name: 'Facturas' })

    // Sin pasar por el listado no hay estado que recordar: el enlace va al módulo.
    renderizar('/facturas/1')
    await screen.findAllByRole('heading', { level: 1, name: 'Factura A-00123' })
    const volver = screen.getAllByRole('link', { name: 'Facturas' })
    expect(volver.some((enlace) => enlace.getAttribute('href') === '/facturas')).toBe(true)
    await usuario.click(volver.find((enlace) => enlace.getAttribute('href') === '/facturas')!)
  })
})
