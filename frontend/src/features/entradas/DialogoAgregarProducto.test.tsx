import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { productoResumen } from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, PAGINA_VACIA, simularApi } from '../../test/simularApi'
import { variacionCosto } from '../../test/datosEntradas'
import { DialogoAgregarProducto } from './DialogoAgregarProducto'

it('rellena el costo habitual y muestra aumentos y disminuciones calculados por el backend', async () => {
  const producto = productoResumen({ costo_habitual: '10.0000' })
  const espia = simularApi({
    'GET /api/v1/productos': () => respuestaJson({ ...PAGINA_VACIA, elementos: [producto], total: 1 }),
    'GET /api/v1/productos/5/variacion-costo': (_opciones, consulta) => respuestaJson(
      consulta.get('costo_nuevo') === '12'
        ? variacionCosto({ costo_anterior: '10.0000', costo_nuevo: '12.0000', diferencia: '2.0000', porcentaje: '20.00' })
        : consulta.get('costo_nuevo') === '8'
          ? variacionCosto({ costo_anterior: '10.0000', costo_nuevo: '8.0000', diferencia: '-2.0000', porcentaje: '-20.00', sentido: 'DISMINUCION' })
          : variacionCosto({ costo_anterior: '10.0000', costo_nuevo: '10.0000', diferencia: '0.0000', porcentaje: '0.00', sentido: 'IGUAL' }),
    ),
  })
  const usuario = userEvent.setup()
  const alAgregar = vi.fn().mockResolvedValue(undefined)
  render(<DialogoAgregarProducto catalogos={{ unidades: [], categorias: [], proveedores: [] }} alCerrar={vi.fn()} alAgregar={alAgregar} />)
  await usuario.click(await screen.findByRole('button', { name: /CEM-001/ }))
  const dialogo = screen.getByRole('dialog')
  const costo = within(dialogo).getByLabelText('Costo por sco ($)')
  expect(costo).toHaveValue('10')
  expect(await within(dialogo).findByText('Sin cambio')).toBeInTheDocument()
  await usuario.clear(costo)
  await usuario.type(costo, '12')
  expect(await within(dialogo).findByText('Sube +20 %')).toBeInTheDocument()
  await usuario.clear(costo)
  await usuario.type(costo, '8')
  expect(await within(dialogo).findByText('Baja −20 %')).toBeInTheDocument()
  await usuario.type(within(dialogo).getByLabelText('Cantidad recibida (sco)'), '5')
  await usuario.click(within(dialogo).getByRole('button', { name: 'Añadir a la entrada' }))
  expect(alAgregar).toHaveBeenCalledWith(expect.objectContaining({ cantidad: '5', costo_unitario: '8' }))
  expect(llamadasA(espia, 'GET /api/v1/productos/5/variacion-costo').at(-1)?.consulta.get('costo_nuevo')).toBe('8')
})

it.each([null, '0.0000'])('mantiene la diferencia entre costo ausente y cero: %s', async (habitual) => {
  const producto = productoResumen({ costo_habitual: habitual })
  simularApi({
    'GET /api/v1/productos': () => respuestaJson({ ...PAGINA_VACIA, elementos: [producto], total: 1 }),
    'GET /api/v1/productos/5/variacion-costo': () => respuestaJson(variacionCosto({ costo_anterior: habitual, costo_nuevo: '0.0000', diferencia: '0.0000', sentido: 'IGUAL', porcentaje: null })),
  })
  const usuario = userEvent.setup()
  render(<DialogoAgregarProducto catalogos={{ unidades: [], categorias: [], proveedores: [] }} alCerrar={vi.fn()} alAgregar={vi.fn()} />)
  await usuario.click(await screen.findByRole('button', { name: /CEM-001/ }))
  expect(screen.getByLabelText('Costo por sco ($)')).toHaveValue(habitual === null ? '' : '0')
  if (habitual === null) expect(screen.getByText('Sin referencia')).toBeInTheDocument()
})
