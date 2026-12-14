import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import { facturaResumen } from '../../test/datosFacturas'
import {
  costoHistorico,
  pagina,
  productoCandidato,
  productoResumen,
} from '../../test/datosInventario'
import { alertaAgotado, alertaPorReabastecer, dashboard, indicadores } from '../../test/datosPanel'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi, type TablaApi } from '../../test/simularApi'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'
import type { Dashboard } from '../../types/dashboard'

function renderizar(ruta = '/dashboard') {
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

const conDashboard = (datos: Dashboard, extra: TablaApi = {}): TablaApi => ({
  'GET /api/v1/dashboard': () => respuestaJson(datos),
  ...extra,
})

/** Un catálogo con las cifras del PRD §6.3: 1 agotado, 1 por reabastecer, 3 disponibles. */
const CON_DATOS = dashboard({
  indicadores: indicadores({
    productos_activos: 5,
    productos_disponibles: 3,
    productos_por_reabastecer: 1,
    productos_agotados: 1,
    productos_inactivos: 2,
    proveedores_activos: 4,
    facturas_registradas: 9,
  }),
  distribucion: [
    { estado: 'AGOTADO', cantidad: 1 },
    { estado: 'REABASTECER', cantidad: 1 },
    { estado: 'DISPONIBLE', cantidad: 3 },
  ],
  por_reabastecer: [alertaPorReabastecer()],
  agotados: [alertaAgotado()],
  total_alertas: 2,
  criticas: 1,
  advertencias: 1,
  inversion_por_proveedor: [
    { proveedor_id: 4, nombre_comercial: 'Materiales del Istmo, S.A.', total: '1250.00' },
    { proveedor_id: 7, nombre_comercial: 'Ferretería La Esquina', total: '400.00' },
  ],
})

const tarjeta = (titulo: string) =>
  screen.getByRole('heading', { name: titulo }).closest('section') as HTMLElement

describe('Dashboard', () => {
  it('una sola consulta trae indicadores, gráficos y listas', async () => {
    const espia = simularApi(conDashboard(CON_DATOS))
    renderizar()

    expect(await screen.findByRole('heading', { name: 'Recuento del inventario' })).toBeVisible()
    expect(llamadasA(espia, 'GET /api/v1/dashboard')).toHaveLength(1)
  })

  it('el recuento muestra las cifras generales y cada renglón abre su módulo filtrado', async () => {
    simularApi(conDashboard(CON_DATOS))
    renderizar()

    await screen.findByRole('heading', { name: 'Recuento del inventario' })
    const recuento = within(tarjeta('Recuento del inventario'))
    const renglon = (etiqueta: string) =>
      recuento.getByRole('link', { name: new RegExp(`^${etiqueta}`) })
    expect(renglon('Productos activos')).toHaveTextContent('5')
    expect(renglon('Productos activos')).toHaveAttribute('href', '/productos')
    expect(renglon('Disponibles')).toHaveTextContent('3')
    expect(renglon('Disponibles')).toHaveAttribute('href', '/productos?existencias=DISPONIBLE')
    expect(renglon('Por reabastecer')).toHaveAttribute('href', '/productos?existencias=REABASTECER')
    expect(renglon('Agotados')).toHaveAttribute('href', '/productos?existencias=AGOTADO')
    expect(renglon('Proveedores activos')).toHaveTextContent('4')
    expect(renglon('Proveedores activos')).toHaveAttribute('href', '/proveedores')
    expect(renglon('Facturas registradas')).toHaveTextContent('9')
    expect(renglon('Facturas registradas')).toHaveAttribute('href', '/facturas')
  })

  it('la distribución dice cada estado con su texto, su cantidad y su proporción', async () => {
    simularApi(conDashboard(CON_DATOS))
    renderizar()
    await screen.findByRole('heading', { name: 'Distribución por estado' })

    const distribucion = within(tarjeta('Distribución por estado'))
    const renglones = distribucion.getAllByRole('listitem')
    expect(renglones).toHaveLength(3)
    expect(renglones[0]).toHaveTextContent('Agotado')
    expect(renglones[0]).toHaveTextContent('1')
    expect(renglones[0]).toHaveTextContent('20 %')
    expect(renglones[2]).toHaveTextContent('Disponible')
    expect(renglones[2]).toHaveTextContent('60 %')
  })

  it('reabastecimiento dibuja la barra de los que piden reponerse, no la de los agotados', async () => {
    simularApi(conDashboard(CON_DATOS))
    renderizar()
    await screen.findByRole('heading', { name: 'Reabastecimiento' })

    const bloque = within(tarjeta('Reabastecimiento'))
    expect(bloque.getByRole('link', { name: /Arena fina/ })).toHaveAttribute('href', '/productos/2')
    // Las cifras son las del backend: existencias, punto de reorden y unidad base.
    expect(tarjeta('Reabastecimiento')).toHaveTextContent('15 de 20 sco')
    expect(tarjeta('Reabastecimiento')).not.toHaveTextContent('0 de 20 sco')
    // El agotado se enumera: su barra siempre mediría cero.
    const agotados = within(bloque.getByRole('list', { name: 'Productos agotados' }))
    expect(agotados.getByRole('link', { name: /Cemento gris 42,5 kg/ })).toHaveAttribute(
      'href',
      '/productos/1',
    )
    expect(bloque.getByRole('link', { name: '1 agotado' })).toHaveAttribute(
      'href',
      '/productos?existencias=AGOTADO',
    )
  })

  it('la inversión por proveedor mide cada importe contra el mayor y enlaza a sus facturas', async () => {
    simularApi(conDashboard(CON_DATOS))
    renderizar()
    await screen.findByRole('heading', { name: 'Inversión por proveedor' })

    const bloque = within(tarjeta('Inversión por proveedor'))
    expect(bloque.getByRole('link', { name: 'Materiales del Istmo, S.A.' })).toHaveAttribute(
      'href',
      '/facturas?proveedor_id=4',
    )
    expect(tarjeta('Inversión por proveedor')).toHaveTextContent('$1,250.00')
    expect(tarjeta('Inversión por proveedor')).toHaveTextContent('$400.00')
    const barras = tarjeta('Inversión por proveedor').querySelectorAll('[role="img"] > span')
    expect(barras[0]).toHaveStyle({ width: '100%' })
    expect(barras[1]).toHaveStyle({ width: '32%' })
  })

  it('sin alertas lo dice con texto, no con un hueco vacío', async () => {
    simularApi(
      conDashboard(
        dashboard({
          indicadores: indicadores({ productos_activos: 3, productos_disponibles: 3 }),
          distribucion: [{ estado: 'DISPONIBLE', cantidad: 3 }],
        }),
      ),
    )
    renderizar()

    expect(await screen.findByRole('heading', { name: 'Reabastecimiento' })).toBeVisible()
    expect(
      screen.getByText(/Todas las existencias están por encima de su punto de reorden/),
    ).toBeVisible()
  })

  it('cuando hay más productos en atención que los mostrados, lleva al listado completo', async () => {
    simularApi(conDashboard({ ...CON_DATOS, total_alertas: 11, criticas: 6, advertencias: 5 }))
    renderizar()
    await screen.findByRole('heading', { name: 'Reabastecimiento' })

    expect(
      screen.getByRole('link', { name: 'Ver los 11 productos que requieren atención' }),
    ).toBeVisible()
  })

  it('las facturas recientes y las variaciones recientes enlazan a su registro', async () => {
    simularApi(
      conDashboard({
        ...CON_DATOS,
        facturas_recientes: [facturaResumen({ id: 3, numero_original: 'A-00123' })],
        variaciones_recientes: [
          costoHistorico({
            id: 8,
            producto: productoCandidato({ id: 5 }),
          }),
        ],
      }),
    )
    renderizar()
    await screen.findByRole('heading', { name: 'Facturas recientes' })

    expect(
      within(tarjeta('Facturas recientes')).getByRole('link', { name: /A-00123/ }),
    ).toHaveAttribute('href', '/facturas/3')
    const variaciones = within(tarjeta('Variaciones de costo recientes'))
    expect(variaciones.getByRole('link', { name: /Cemento gris 42,5 kg/ })).toHaveAttribute(
      'href',
      '/productos/5',
    )
    expect(variaciones.getByRole('link', { name: 'Ver el reporte' })).toHaveAttribute(
      'href',
      '/reportes?tipo=variaciones',
    )
  })

  it('la columna de importes mide cada factura contra la mayor de las listadas', async () => {
    simularApi(
      conDashboard({
        ...CON_DATOS,
        facturas_recientes: [
          facturaResumen({ id: 1, numero_original: 'A-00100', total: '1000.00' }),
          facturaResumen({ id: 2, numero_original: 'A-00101', total: '250.00' }),
          facturaResumen({ id: 3, numero_original: 'A-00102', total: null }),
        ],
      }),
    )
    renderizar()
    await screen.findByRole('heading', { name: 'Facturas recientes' })

    const bloque = tarjeta('Facturas recientes')
    const reglas = bloque.querySelectorAll<HTMLElement>('.barra')
    expect(reglas).toHaveLength(2)
    expect(reglas[0].style.width).toBe('100%')
    expect(reglas[1].style.width).toBe('25%')
    // Un total que no se pudo leer no dibuja regla: no vale cero (RF-26).
    expect(within(bloque).getByText('No legible')).toBeVisible()
  })

  it('el eje de variaciones separa lo que subió de lo que bajó, a escala de la mayor', async () => {
    simularApi(
      conDashboard({
        ...CON_DATOS,
        variaciones_recientes: [
          costoHistorico({
            id: 1,
            producto: productoCandidato({ id: 5, nombre: 'Cemento gris 42,5 kg' }),
            variacion: {
              costo_anterior: '10.0000',
              costo_nuevo: '12.0000',
              diferencia: '2.0000',
              porcentaje: '20.00',
              sentido: 'AUMENTO',
            },
          }),
          costoHistorico({
            id: 2,
            producto: productoCandidato({ id: 6, nombre: 'Arena fina' }),
            variacion: {
              costo_anterior: '10.0000',
              costo_nuevo: '9.0000',
              diferencia: '-1.0000',
              porcentaje: '-10.00',
              sentido: 'DISMINUCION',
            },
          }),
          costoHistorico({
            id: 3,
            producto: productoCandidato({ id: 7, nombre: 'Clavo de 2"' }),
            variacion: {
              costo_anterior: null,
              costo_nuevo: '4.0000',
              diferencia: null,
              porcentaje: null,
              sentido: 'SIN_REFERENCIA',
            },
          }),
        ],
      }),
    )
    renderizar()
    await screen.findByRole('heading', { name: 'Variaciones de costo recientes' })

    const bloque = tarjeta('Variaciones de costo recientes')
    const barras = bloque.querySelectorAll<HTMLElement>('.barra')
    // Cada lado del eje es la mitad del carril: la mayor variación llega al extremo.
    expect(barras).toHaveLength(2)
    expect(barras[0].dataset.hacia).toBe('derecha')
    expect(barras[0].style.width).toBe('50%')
    expect(barras[1].dataset.hacia).toBe('izquierda')
    expect(barras[1].style.width).toBe('25%')
    // Sin costo anterior no hay porcentaje ni barra: N/D, nunca un 0 % inventado (RN-13).
    expect(within(bloque).getByText('N/D')).toBeVisible()
    expect(bloque).toHaveTextContent('+20 % · +$2.00')
    expect(bloque).toHaveTextContent('−10 % · -$1.00')
    // El porcentaje con su signo y el lado del eje ya dicen el sentido: la insignia no lo
    // repite, y se reserva para lo que la barra no puede decir.
    expect(bloque).not.toHaveTextContent('Sube')
    expect(within(bloque).getByText('Primer costo')).toBeVisible()
  })

  it('con el catálogo vacío invita a registrar productos en lugar de mostrar ceros', async () => {
    simularApi(conDashboard(dashboard()))
    renderizar()

    expect(await screen.findByText('Todavía no hay nada que mostrar')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Ir a Productos' })).toHaveAttribute(
      'href',
      '/productos',
    )
    expect(screen.queryByRole('heading', { name: 'Recuento del inventario' })).toBeNull()
  })

  it('si la consulta falla lo dice y ofrece reintentar', async () => {
    const usuario = renderizarConError()
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeVisible()
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { name: 'Recuento del inventario' })).toBeVisible()
  })

  it('Actualizar vuelve a consultar el dashboard y las alertas de la campana', async () => {
    const espia = simularApi(conDashboard(CON_DATOS))
    const usuario = renderizar()
    await screen.findByRole('heading', { name: 'Recuento del inventario' })
    const alertasAntes = llamadasA(espia, 'GET /api/v1/alertas').length

    await usuario.click(screen.getByRole('button', { name: 'Actualizar' }))
    expect(llamadasA(espia, 'GET /api/v1/dashboard')).toHaveLength(2)
    expect(llamadasA(espia, 'GET /api/v1/alertas').length).toBe(alertasAntes + 1)
  })
})

/** Primera respuesta con error y la siguiente correcta, para probar el reintento. */
function renderizarConError() {
  let primera = true
  simularApi({
    'GET /api/v1/dashboard': () => {
      if (primera) {
        primera = false
        return respuestaJson({ detail: 'Servicio no disponible.' }, 503)
      }
      return respuestaJson(CON_DATOS)
    },
    'GET /api/v1/productos': () => respuestaJson(pagina([productoResumen()])),
  })
  return renderizar()
}
