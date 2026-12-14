import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { llamadasA, simularApi } from '../../test/simularApi'
import { respuestaJson } from '../../test/simularSalud'
import { BotonExportar } from './BotonExportar'
import { FILTROS_REPORTES_VACIOS, type FiltrosUrlReportes } from './filtrosReportes'

const crearUrl = vi.fn(() => 'blob:reporte-generado')
const revocarUrl = vi.fn()

beforeEach(() => {
  const OriginalURL = URL
  vi.stubGlobal('URL', class extends OriginalURL {
    static createObjectURL = crearUrl
    static revokeObjectURL = revocarUrl
  })
  crearUrl.mockClear()
  revocarUrl.mockClear()
})
afterEach(() => vi.unstubAllGlobals())

function montar(cambios: Partial<FiltrosUrlReportes> = {}) {
  render(<ProveedorAvisos><BotonExportar filtros={{ ...FILTROS_REPORTES_VACIOS, ...cambios }} /></ProveedorAvisos>)
  return userEvent.setup()
}

const respuestaArchivo = (formato: 'pdf' | 'xlsx') => new Response('contenido-del-archivo', {
  headers: {
    'Content-Type': formato === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="SIRA-reporte.${formato}"`,
  },
})

describe('Exportación de reportes', () => {
  it.each(['pdf', 'xlsx'] as const)('descarga %s con los filtros y orden de inventario, sin paginación', async formato => {
    const espia = simularApi({ 'GET /api/v1/reportes/inventario/exportar': () => respuestaArchivo(formato) })
    const descargar = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const usuario = montar({ categoria: '2', proveedor: '7', estadoExistencias: 'REABASTECER', pagina: 3, porPagina: 10, orden: { campo: 'nombre', descendente: true } })
    await usuario.click(screen.getByRole('button', { name: 'Exportar' }))
    const opciones = within(screen.getByRole('group', { name: 'Formatos de exportación' }))
    expect(opciones.getByText('Incluye todos los registros con los filtros aplicados.')).toBeVisible()
    await usuario.click(opciones.getByRole('button', { name: formato === 'pdf' ? /PDF/ : /Excel/ }))
    await waitFor(() => expect(descargar).toHaveBeenCalledOnce())
    const llamada = llamadasA(espia, 'GET /api/v1/reportes/inventario/exportar')[0]
    expect(Object.fromEntries(llamada.consulta)).toMatchObject({ formato, categoria_id: '2', proveedor_id: '7', estado_existencias: 'REABASTECER', orden: '-nombre' })
    expect(llamada.consulta.has('pagina')).toBe(false)
    expect(llamada.consulta.has('por_pagina')).toBe(false)
    expect(llamada.opciones?.credentials).toBe('same-origin')
    expect(crearUrl).toHaveBeenCalledOnce()
  })

  it('exporta fechas impresas de facturas sin convertirlas en instantes', async () => {
    const espia = simularApi({ 'GET /api/v1/reportes/facturas/exportar': () => respuestaArchivo('pdf') })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const usuario = montar({ tipo: 'facturas', producto: '9', proveedor: '7', desde: '2026-12-01', hasta: '2026-12-05' })
    await usuario.click(screen.getByRole('button', { name: 'Exportar' }))
    await usuario.click(screen.getByRole('button', { name: /PDF/ }))
    await waitFor(() => expect(crearUrl).toHaveBeenCalledOnce())
    expect(Object.fromEntries(llamadasA(espia, 'GET /api/v1/reportes/facturas/exportar')[0].consulta)).toMatchObject({ producto_id: '9', proveedor_id: '7', desde: '2026-12-01', hasta: '2026-12-05' })
  })

  it.each(['pdf', 'xlsx'] as const)('exporta entradas en %s con sus filtros y sin paginación', async (formato) => {
    const espia = simularApi({ 'GET /api/v1/reportes/entradas/exportar': () => respuestaArchivo(formato) })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const usuario = montar({ tipo: 'entradas', proveedor: '7', producto: '9', estadoEntrada: 'CANCELADA', origenEntrada: 'MANUAL', desde: '2026-12-01', hasta: '2026-12-05', pagina: 2 })
    await usuario.click(screen.getByRole('button', { name: 'Exportar' }))
    await usuario.click(screen.getByRole('button', { name: formato === 'pdf' ? /PDF/ : /Excel/ }))
    await waitFor(() => expect(crearUrl).toHaveBeenCalledOnce())
    const q = llamadasA(espia, 'GET /api/v1/reportes/entradas/exportar')[0].consulta
    expect(q.get('origen')).toBe('MANUAL')
    expect(q.get('estado')).toBe('CANCELADA')
    expect(q.get('producto_id')).toBe('9')
    expect(q.get('desde')).toBe(new Date(2026, 11, 1).toISOString())
    expect(q.get('hasta')).toBe(new Date(2026, 11, 6).toISOString())
    expect(q.has('pagina')).toBe(false)
  })

  it('exporta variaciones con el rango local semiabierto y el tipo de costo', async () => {
    const espia = simularApi({ 'GET /api/v1/reportes/variaciones-costo/exportar': () => respuestaArchivo('xlsx') })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const usuario = montar({ tipo: 'variaciones', producto: '9', tipoCosto: 'PROMOCIONAL', desde: '2026-12-01', hasta: '2026-12-05' })
    await usuario.click(screen.getByRole('button', { name: 'Exportar' }))
    await usuario.click(screen.getByRole('button', { name: /Excel/ }))
    await waitFor(() => expect(crearUrl).toHaveBeenCalledOnce())
    const q = llamadasA(espia, 'GET /api/v1/reportes/variaciones-costo/exportar')[0].consulta
    expect(q.get('tipo')).toBe('PROMOCIONAL')
    expect(q.get('desde')).toBe(new Date(2026, 11, 1).toISOString())
    expect(q.get('hasta')).toBe(new Date(2026, 11, 6).toISOString())
    expect(q.has('pagina')).toBe(false)
  })

  it('muestra el error en español y permite volver a exportar', async () => {
    simularApi({ 'GET /api/v1/reportes/inventario/exportar': () => respuestaJson({ detail: 'No se pudo generar el archivo.' }, 503) })
    const usuario = montar()
    await usuario.click(screen.getByRole('button', { name: 'Exportar' }))
    await usuario.click(screen.getByRole('button', { name: /PDF/ }))
    expect(await screen.findByText('No se pudo generar el archivo.')).toBeVisible()
    expect(crearUrl).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Exportar' })).not.toHaveAttribute('aria-disabled')
  })

  it('una respuesta JSON de éxito no se descarga como un archivo falso', async () => {
    simularApi({ 'GET /api/v1/reportes/inventario/exportar': () => respuestaJson({ elementos: [] }) })
    const usuario = montar()
    await usuario.click(screen.getByRole('button', { name: 'Exportar' }))
    await usuario.click(screen.getByRole('button', { name: /PDF/ }))
    expect(await screen.findByText(/El servidor no devolvió un archivo válido/)).toBeVisible()
    expect(crearUrl).not.toHaveBeenCalled()
  })

  it('cierra las opciones con Escape y devuelve el foco al botón', async () => {
    const usuario = montar()
    const boton = screen.getByRole('button', { name: 'Exportar' })
    await usuario.click(boton)
    await usuario.tab()
    await usuario.keyboard('{Escape}')
    expect(screen.queryByRole('group', { name: 'Formatos de exportación' })).toBeNull()
    expect(boton).toHaveFocus()
  })
})
