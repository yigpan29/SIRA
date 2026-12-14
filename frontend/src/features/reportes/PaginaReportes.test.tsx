import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import { entradaResumen } from '../../test/datosEntradas'
import { facturaResumen } from '../../test/datosFacturas'
import {
  costoHistorico,
  historialCostos,
  pagina,
  productoCandidato,
  productoResumen,
  proveedor,
  UNIDAD_SACO,
} from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi, PAGINA_VACIA, type TablaApi } from '../../test/simularApi'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

function renderizar(ruta = '/reportes') {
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

const INVENTARIO = [
  productoResumen({
    id: 1,
    codigo_interno: 'CEM-425',
    nombre: 'Cemento gris 42,5 kg',
    unidad_base: UNIDAD_SACO,
    existencias: '0.0000',
    punto_reorden: '20.0000',
    costo_habitual: '12.500000',
    estado_existencias: 'AGOTADO',
  }),
  productoResumen({
    id: 2,
    codigo_interno: 'ARE-FIN',
    nombre: 'Arena fina',
    unidad_base: UNIDAD_SACO,
    existencias: '15.0000',
    punto_reorden: '20.0000',
    costo_habitual: null,
    estado_existencias: 'REABASTECER',
  }),
]

/** Respuestas de los tres reportes; cada prueba cambia la que le interesa. */
const REPORTES: TablaApi = {
  'GET /api/v1/reportes/inventario': () => respuestaJson(pagina(INVENTARIO)),
  'GET /api/v1/reportes/facturas': () =>
    respuestaJson(pagina([facturaResumen({ id: 3, numero_original: 'A-00123' })])),
  'GET /api/v1/reportes/variaciones-costo': () =>
    respuestaJson(
      historialCostos([
        costoHistorico({
          id: 8,
          producto: productoCandidato({ id: 1 }),
        }),
      ]),
    ),
  'GET /api/v1/proveedores': () =>
    respuestaJson(pagina([proveedor({ id: 7, nombre_comercial: 'Ferretería El Clavo' })])),
}

const pestanas = () => within(screen.getByRole('group', { name: 'Reporte' }))
const ultimaConsulta = (espia: ReturnType<typeof simularApi>, clave: string) =>
  Object.fromEntries(llamadasA(espia, clave).at(-1)!.consulta)

describe('Reportes', () => {
  it('son cuatro reportes independientes y abre el de inventario', async () => {
    const espia = simularApi(REPORTES)
    renderizar()

    expect(await screen.findByRole('cell', { name: /Cemento gris 42,5 kg/ })).toBeInTheDocument()
    const botones = pestanas().getAllByRole('button')
    expect(botones.map((boton) => boton.textContent)).toEqual([
      'Inventario',
      'Entradas de inventario',
      'Facturas',
      'Variaciones de costos',
    ])
    expect(botones[0]).toHaveAttribute('aria-pressed', 'true')
    expect(llamadasA(espia, 'GET /api/v1/reportes/inventario')).toHaveLength(1)
  })

  it('el reporte de entradas muestra las manuales sin factura y conserva sus filtros', async () => {
    const espia = simularApi({ ...REPORTES,
      'GET /api/v1/reportes/entradas': () => respuestaJson(pagina([
        entradaResumen({ id: 13, origen: 'MANUAL', numero_factura: null, estado: 'CANCELADA' }),
      ])),
    })
    renderizar('/reportes?tipo=entradas&origen=MANUAL&estado=CANCELADA&proveedor=7&producto=5&desde=2026-12-01&hasta=2026-12-02')
    const enlace = await screen.findByRole('link', { name: 'Entrada n.º 13' })
    expect(enlace).toHaveAttribute('href', '/entradas/13')
    expect(screen.getByRole('cell', { name: 'Sin factura' })).toBeInTheDocument()
    expect(ultimaConsulta(espia, 'GET /api/v1/reportes/entradas')).toMatchObject({ origen: 'MANUAL', estado: 'CANCELADA', proveedor_id: '7', producto_id: '5' })
    expect(llamadasA(espia, 'GET /api/v1/reportes/facturas')).toHaveLength(0)
  })

  it('el reporte de inventario muestra existencias, punto de reorden, costo y estado', async () => {
    simularApi(REPORTES)
    renderizar()

    const fila = (await screen.findByRole('cell', { name: /Cemento gris 42,5 kg/ })).closest(
      'tr',
    ) as HTMLElement
    expect(fila).toHaveTextContent('CEM-425')
    expect(fila).toHaveTextContent('0 sco')
    expect(fila).toHaveTextContent('20 sco')
    expect(within(fila).getByText('Agotado')).toBeInTheDocument()
    expect(within(fila).getByRole('link', { name: 'Cemento gris 42,5 kg' })).toHaveAttribute(
      'href',
      '/productos/1',
    )
    // Sin costo habitual no se escribe 0: se dice que no hay (RN-15).
    const sinCosto = screen.getByRole('cell', { name: /Arena fina/ }).closest('tr') as HTMLElement
    expect(sinCosto).toHaveTextContent('Sin registrar')
  })

  it('la URL lleva el reporte y sus filtros, y el backend los recibe', async () => {
    const espia = simularApi(REPORTES)
    renderizar('/reportes?existencias=AGOTADO&categoria=3&proveedor=7')

    await screen.findByRole('cell', { name: /Cemento gris 42,5 kg/ })
    expect(ultimaConsulta(espia, 'GET /api/v1/reportes/inventario')).toMatchObject({
      estado_existencias: 'AGOTADO',
      categoria_id: '3',
      proveedor_id: '7',
    })
  })

  it('cambiar de reporte consulta el otro endpoint y no arrastra los filtros del anterior', async () => {
    const espia = simularApi(REPORTES)
    const usuario = renderizar('/reportes?existencias=AGOTADO')
    await screen.findByRole('cell', { name: /Cemento gris 42,5 kg/ })

    await usuario.click(pestanas().getByRole('button', { name: 'Facturas' }))
    expect(await screen.findByRole('cell', { name: /A-00123/ })).toBeInTheDocument()
    const consulta = ultimaConsulta(espia, 'GET /api/v1/reportes/facturas')
    expect(consulta.estado_existencias).toBeUndefined()
    expect(consulta.existencias).toBeUndefined()
  })

  it('el período del reporte de facturas se aplica al pulsar, no en cada tecla', async () => {
    const espia = simularApi(REPORTES)
    const usuario = renderizar('/reportes?tipo=facturas')
    await screen.findByRole('cell', { name: /A-00123/ })
    const antes = llamadasA(espia, 'GET /api/v1/reportes/facturas').length

    await usuario.type(screen.getByLabelText(/^Desde/), '2026-12-01')
    expect(llamadasA(espia, 'GET /api/v1/reportes/facturas')).toHaveLength(antes)

    await usuario.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    expect(ultimaConsulta(espia, 'GET /api/v1/reportes/facturas').desde).toBe('2026-12-01')
  })

  it('un rango invertido se avisa en el campo y no se consulta', async () => {
    const espia = simularApi(REPORTES)
    const usuario = renderizar('/reportes?tipo=facturas')
    await screen.findByRole('cell', { name: /A-00123/ })
    const antes = llamadasA(espia, 'GET /api/v1/reportes/facturas').length

    await usuario.type(screen.getByLabelText(/^Desde/), '2026-12-20')
    await usuario.type(screen.getByLabelText(/^Hasta/), '2026-12-01')
    await usuario.click(screen.getByRole('button', { name: 'Aplicar filtros' }))

    expect(screen.getByText('La fecha final no puede ser anterior a la inicial.')).toBeVisible()
    expect(llamadasA(espia, 'GET /api/v1/reportes/facturas')).toHaveLength(antes)
  })

  it('el reporte de variaciones envía el período con zona horaria y el tipo de costo', async () => {
    const espia = simularApi(REPORTES)
    const usuario = renderizar('/reportes?tipo=variaciones')
    await screen.findByRole('cell', { name: /Cemento gris 42,5 kg/ })

    await usuario.click(
      within(screen.getByRole('group', { name: 'Tipo de costo' })).getByRole('button', {
        name: 'Promociones',
      }),
    )
    await usuario.type(screen.getByLabelText(/^Desde/), '2026-12-01')
    await usuario.click(screen.getByRole('button', { name: 'Aplicar filtros' }))

    const consulta = ultimaConsulta(espia, 'GET /api/v1/reportes/variaciones-costo')
    expect(consulta.tipo).toBe('PROMOCIONAL')
    // Instante con zona horaria, no una fecha suelta (AGENTS §9).
    expect(consulta.desde).toMatch(/^2026-12-01T\d{2}:\d{2}:\d{2}/)
    expect(consulta.desde).toMatch(/(Z|[+-]\d{2}:\d{2})$/)
  })

  it('el reporte de variaciones enlaza cada fila con la ficha de su producto', async () => {
    simularApi(REPORTES)
    renderizar('/reportes?tipo=variaciones')

    const fila = (await screen.findByRole('cell', { name: /Cemento gris 42,5 kg/ })).closest(
      'tr',
    ) as HTMLElement
    expect(within(fila).getByRole('link', { name: /Cemento gris 42,5 kg/ })).toHaveAttribute(
      'href',
      '/productos/1',
    )
  })

  it('sin coincidencias explica qué revisar y ofrece limpiar los filtros', async () => {
    simularApi({ ...REPORTES, 'GET /api/v1/reportes/inventario': () => respuestaJson(PAGINA_VACIA) })
    const usuario = renderizar('/reportes?existencias=AGOTADO')

    expect(await screen.findByText('Ningún producto coincide con los filtros')).toBeVisible()
    // Hay dos: la de la franja de filtros y la del estado vacío; cualquiera sirve.
    await usuario.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0])
    expect(
      within(screen.getByRole('group', { name: 'Estado de existencias' })).getByRole('button', {
        name: 'Todos',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
  })
})
