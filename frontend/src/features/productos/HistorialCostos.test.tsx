import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { costoHistorico, historialCostos } from '../../test/datosInventario'
import { consultaDe, llamadasA, simularApi, type TablaApi } from '../../test/simularApi'
import { respuestaJson } from '../../test/simularSalud'
import { HistorialCostos } from './HistorialCostos'

/**
 * Variaciones de costo de la ficha del producto (RF-40 a RF-44).
 *
 * Lo que se comprueba: la tabla dice de dónde salió cada costo y enlaza su factura, la
 * variación se presenta tal como la calcula el backend —sin porcentajes inventados— y los
 * filtros viajan en la consulta, incluidas las fechas convertidas a instantes.
 *
 * Qué compras entran en la lista lo decide el backend (solo las que cambiaron el costo),
 * así que aquí se comprueba lo que le toca a la pantalla: decirlo, para que nadie busque
 * una compra que no va a encontrar.
 */

const RUTA = 'GET /api/v1/productos/5/costos'

function renderizar(rutas: TablaApi) {
  const espia = simularApi(rutas)
  const usuario = userEvent.setup()
  render(
    <MemoryRouter>
      <HistorialCostos productoId={5} unidadBase="sco" />
    </MemoryRouter>,
  )
  return { espia, usuario }
}

/** La última consulta enviada al historial. */
function ultimaConsulta(espia: ReturnType<typeof simularApi>): URLSearchParams {
  const llamadas = espia.mock.calls.filter(([entrada]) => String(entrada).includes('/costos'))
  return consultaDe(llamadas[llamadas.length - 1][0] as string)
}

async function filas() {
  const tabla = await screen.findByRole('table', { name: 'Variaciones de costo' })
  const [, ...cuerpo] = within(tabla).getAllByRole('row')
  return { tabla, cuerpo }
}

describe('Variaciones de costo', () => {
  beforeEach(() => {
    document.title = ''
  })

  it('muestra fecha, proveedor, factura enlazada, costos y la variación', async () => {
    renderizar({ [RUTA]: () => respuestaJson(historialCostos([costoHistorico()])) })

    const { tabla, cuerpo } = await filas()
    expect(within(tabla).getByRole('columnheader', { name: 'Costo por sco' })).toBeInTheDocument()
    const fila = cuerpo[0]
    expect(within(fila).getByText('Ferretería El Clavo')).toBeInTheDocument()
    expect(within(fila).getByText('$10.00')).toBeInTheDocument()
    expect(within(fila).getByText('$12.00')).toBeInTheDocument()
    expect(within(fila).getByText('+$2.00')).toBeInTheDocument()
    expect(within(fila).getByText('Sube +20 %')).toBeInTheDocument()
    // La factura se abre desde el historial: es como se verifica una variación extraña.
    expect(within(fila).getByRole('link', { name: /A-00123/ })).toHaveAttribute('href', '/facturas/3')
  })

  it('una promoción se distingue y conserva su costo real', async () => {
    renderizar({
      [RUTA]: () =>
        respuestaJson(
          historialCostos([
            costoHistorico({
              tipo: 'PROMOCIONAL',
              variacion: {
                costo_anterior: '12.0000',
                costo_nuevo: '8.0000',
                diferencia: null,
                porcentaje: null,
                sentido: 'PROMOCIONAL',
              },
            }),
          ]),
        ),
    })

    const { cuerpo } = await filas()
    expect(within(cuerpo[0]).getByText('Promoción')).toBeInTheDocument()
    expect(within(cuerpo[0]).getByText('$8.00')).toBeInTheDocument()
    expect(within(cuerpo[0]).queryByText('-$4.00')).not.toBeInTheDocument()
    expect(within(cuerpo[0]).queryByText(/Baja|%|Primer costo/)).not.toBeInTheDocument()
  })

  it('el primer costo de un producto no inventa una variación (RN-13)', async () => {
    renderizar({
      [RUTA]: () =>
        respuestaJson(
          historialCostos([
            costoHistorico({
              variacion: {
                costo_anterior: null,
                costo_nuevo: '9.0000',
                diferencia: null,
                porcentaje: null,
                sentido: 'SIN_REFERENCIA',
              },
            }),
          ]),
        ),
    })

    const { cuerpo } = await filas()
    expect(within(cuerpo[0]).getByText('N/D')).toBeInTheDocument()
    expect(within(cuerpo[0]).getByText('Primer costo')).toBeInTheDocument()
    expect(within(cuerpo[0]).queryByText(/%/)).not.toBeInTheDocument()
  })

  it('dice que las compras al mismo costo no se listan, para no hacerlas buscar', async () => {
    renderizar({ [RUTA]: () => respuestaJson(historialCostos([costoHistorico()])) })

    expect(await screen.findByRole('heading', { name: 'Variaciones de costo' })).toBeInTheDocument()
    expect(
      screen.getByText(/Las compras al mismo costo no aparecen aquí; quedan registradas en el historial de entradas/),
    ).toBeInTheDocument()
  })

  it('una compra sin factura enlaza su entrada manual', async () => {
    renderizar({
      [RUTA]: () =>
        respuestaJson(historialCostos([costoHistorico({ factura: null, proveedor: null, entrada_id: 11 })], [])),
    })

    const { cuerpo } = await filas()
    expect(within(cuerpo[0]).getByText('Sin proveedor')).toBeInTheDocument()
    expect(within(cuerpo[0]).getByRole('link', { name: 'Entrada manual' })).toHaveAttribute('href', '/entradas/11')
  })

  it('sin variaciones explica que el costo habitual se establece con la primera compra, y no ofrece filtros', async () => {
    renderizar({ [RUTA]: () => respuestaJson(historialCostos([])) })

    expect(await screen.findByText('Sin variaciones de costo')).toBeInTheDocument()
    expect(screen.queryByRole('search', { name: 'Filtrar las variaciones de costo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Tipo de costo' })).not.toBeInTheDocument()
  })

  it('las pestañas filtran por tipo de costo', async () => {
    const { espia, usuario } = renderizar({ [RUTA]: () => respuestaJson(historialCostos([costoHistorico()])) })
    await filas()
    expect(ultimaConsulta(espia).get('tipo')).toBeNull()

    await usuario.click(screen.getByRole('button', { name: 'Promociones' }))

    await waitFor(() => expect(ultimaConsulta(espia).get('tipo')).toBe('PROMOCIONAL'))
  })

  it('el filtro de proveedor solo ofrece a quien vendió este producto', async () => {
    const { espia, usuario } = renderizar({
      [RUTA]: () => respuestaJson(historialCostos([costoHistorico()])),
    })
    await filas()

    const selector = screen.getByLabelText('Proveedor')
    expect(within(selector).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Todos',
      'Ferretería El Clavo',
    ])
    await usuario.selectOptions(selector, '7')

    await waitFor(() => expect(ultimaConsulta(espia).get('proveedor_id')).toBe('7'))
    expect(screen.getByLabelText('Quitar filtro Proveedor: Ferretería El Clavo')).toBeInTheDocument()
  })

  it('el rango de fechas viaja como instantes del día local, no como fecha suelta', async () => {
    const { espia, usuario } = renderizar({ [RUTA]: () => respuestaJson(historialCostos([costoHistorico()])) })
    await filas()

    await usuario.type(screen.getByLabelText(/^Desde/), '2026-12-01')
    await waitFor(() => expect(ultimaConsulta(espia).get('desde')).toBeTruthy())

    const desde = ultimaConsulta(espia).get('desde') as string
    // El instante en que empieza el 1 de diciembre en la zona local del navegador.
    expect(new Date(desde).getTime()).toBe(new Date(2026, 11, 1, 0, 0, 0, 0).getTime())

    await usuario.type(screen.getByLabelText(/^Hasta/), '2026-12-31')
    await waitFor(() => expect(ultimaConsulta(espia).get('hasta')).toBeTruthy())

    // El rango es semiabierto: el 31 entra entero porque se cierra con el 1 de enero.
    const hasta = ultimaConsulta(espia).get('hasta') as string
    expect(new Date(hasta).getTime()).toBe(new Date(2027, 0, 1, 0, 0, 0, 0).getTime())
  })

  it('con filtros que no coinciden invita a revisarlos y los limpia', async () => {
    const { espia, usuario } = renderizar({
      [RUTA]: (_opciones, consulta) =>
        respuestaJson(historialCostos(consulta.get('tipo') === 'PROMOCIONAL' ? [] : [costoHistorico()])),
    })
    await filas()

    await usuario.click(screen.getByRole('button', { name: 'Promociones' }))
    expect(await screen.findByText('Ninguna variación coincide')).toBeInTheDocument()

    // El estado vacío está dentro de la tabla; la franja de filtros, fuera.
    const tabla = screen.getByRole('table', { name: 'Variaciones de costo' })
    await usuario.click(within(tabla).getByRole('button', { name: 'Limpiar filtros' }))

    await waitFor(() => expect(ultimaConsulta(espia).get('tipo')).toBeNull())
    expect(llamadasA(espia, RUTA).length).toBeGreaterThan(1)
  })

  it('un fallo del historial se puede reintentar sin recargar la página', async () => {
    let fallar = true
    const { espia, usuario } = renderizar({
      [RUTA]: () =>
        fallar
          ? respuestaJson({ detail: 'No se pudo consultar el historial.' }, 500)
          : respuestaJson(historialCostos([costoHistorico()])),
    })

    expect(await screen.findByText('No se pudo consultar el historial.')).toBeInTheDocument()
    fallar = false
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))

    const { cuerpo } = await filas()
    expect(within(cuerpo[0]).getByText('$12.00')).toBeInTheDocument()
    expect(llamadasA(espia, RUTA).length).toBe(2)
  })
})
