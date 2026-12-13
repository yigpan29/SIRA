import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import type { ProductoDetalle } from '../../types/inventario'
import {
  historialCostos,
  movimiento,
  pagina,
  productoDetalle,
  proveedor,
  resultadoMovimiento,
} from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi, type Manejador, type TablaApi } from '../../test/simularApi'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

const MOVIMIENTOS = pagina([
  movimiento({ id: 2, tipo: 'SALIDA', cantidad: '-1.5000', existencias_anterior: '21.0000', existencias_posterior: '19.5000', motivo: 'Consumo en obra', fecha: '2026-12-05T15:00:00Z' }),
  movimiento({ id: 1 }),
])

/** Producto 5 y sus movimientos; `producto` puede cambiar entre consultas (recarga). */
function rutasProducto(producto: () => ProductoDetalle, extra: TablaApi = {}): TablaApi {
  return {
    'GET /api/v1/productos/5': () => respuestaJson(producto()),
    'GET /api/v1/productos/5/movimientos': () => respuestaJson(MOVIMIENTOS),
    'GET /api/v1/productos/5/costos': () => respuestaJson(historialCostos([])),
    'GET /api/v1/proveedores': () => respuestaJson(pagina([proveedor()])),
    ...extra,
  }
}

function renderizarEn(ruta = '/productos/5') {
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

async function esperarFicha(nombre = 'Cemento gris 42.5 kg') {
  return screen.findByRole('heading', { level: 1, name: nombre })
}

/** Valor (`dd`) de un término (`dt`) de una lista de definición. */
function valorDe(termino: string, contenedor: HTMLElement = document.body) {
  return within(contenedor).getByText(termino, { selector: 'dt' }).nextElementSibling as HTMLElement
}

async function abrirOperacion(usuario: ReturnType<typeof userEvent.setup>, boton: string, formulario: string) {
  await usuario.click(screen.getByRole('button', { name: boton }))
  return screen.findByRole('form', { name: formulario })
}

describe('Detalle de producto: ficha', () => {
  beforeEach(() => {
    document.title = ''
  })

  it('muestra existencias, unidad, estado, códigos de proveedor y movimientos con signo', async () => {
    simularApi(rutasProducto(() => productoDetalle({ existencias: '1250.5000', estado_existencias: 'REABASTECER' })))
    renderizarEn()
    await esperarFicha()
    await waitFor(() => expect(document.title).toBe('Cemento gris 42.5 kg | SIRA'))

    const existencias = screen.getByRole('region', { name: 'Existencias' })
    expect(within(existencias).getByText('1,250.5')).toBeInTheDocument()
    expect(within(existencias).getByText('saco')).toBeInTheDocument()
    // Estado calculado por el backend, aunque 1,250.5 supere el punto de reorden (RN-25).
    expect(within(existencias).getByText('Por reabastecer')).toBeInTheDocument()
    expect(valorDe('Punto de reorden', existencias)).toHaveTextContent('10 sco')
    expect(valorDe('Costo habitual', existencias)).toHaveTextContent('Pendiente de la primera compra normal')

    const codigos = screen.getByRole('region', { name: 'Códigos de proveedor' })
    expect(within(codigos).getByText('Ferretería El Clavo')).toBeInTheDocument()
    expect(within(codigos).getByText('FC-CEM42')).toBeInTheDocument()
    expect(within(codigos).getByText('1 medida del proveedor = 1 sco')).toBeInTheDocument()

    const tabla = await screen.findByRole('table', { name: 'Movimientos de inventario' })
    expect(within(tabla).getByRole('columnheader', { name: 'Cantidad (sco)' })).toBeInTheDocument()
    const [, salida, inicial] = within(tabla).getAllByRole('row')
    expect(within(salida).getByText('Salida manual')).toBeInTheDocument()
    expect(within(salida).getByText('−1.5')).toBeInTheDocument()
    expect(within(salida).getByText('19.5')).toBeInTheDocument()
    expect(within(salida).getByText('Consumo en obra')).toBeInTheDocument()
    expect(within(inicial).getByText('Existencias iniciales')).toBeInTheDocument()
    expect(within(inicial).getByText('+21')).toBeInTheDocument()
    expect(within(inicial).getByText('Sin motivo')).toBeInTheDocument()
  })

  it('un producto inexistente (404) muestra "Este producto no existe"', async () => {
    simularApi()
    renderizarEn('/productos/999')
    expect(await screen.findByRole('heading', { name: 'Este producto no existe' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a productos' })).toHaveAttribute('href', '/productos')
  })

  it('un identificador inválido también se trata como inexistente, sin consultar', async () => {
    const espia = simularApi()
    renderizarEn('/productos/abc')
    expect(await screen.findByRole('heading', { name: 'Este producto no existe' })).toBeInTheDocument()
    expect(espia.mock.calls.some(([entrada]) => String(entrada).startsWith('/api/v1/productos/'))).toBe(false)
  })

  it('otro error (503) ofrece reintentar y no dice que el producto no existe', async () => {
    let intentos = 0
    simularApi(
      rutasProducto(() => productoDetalle(), {
        'GET /api/v1/productos/5': () => {
          intentos += 1
          return intentos === 1
            ? respuestaJson({ detail: 'El servicio está ocupado. Inténtalo de nuevo en unos segundos.' }, 503)
            : respuestaJson(productoDetalle())
        },
      }),
    )
    const usuario = renderizarEn()
    expect(await screen.findByText('El servicio está ocupado. Inténtalo de nuevo en unos segundos.')).toBeInTheDocument()
    expect(screen.queryByText('Este producto no existe')).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await esperarFicha()).toBeInTheDocument()
  })
})

describe('Detalle de producto: salidas y ajustes', () => {
  it('la vista previa de una salida calcula el resultante con decimales exactos', async () => {
    simularApi(rutasProducto(() => productoDetalle({ existencias: '0.3000' })))
    const usuario = renderizarEn()
    await esperarFicha()
    const formulario = await abrirOperacion(usuario, 'Registrar salida', 'Registrar salida')

    expect(valorDe('Existencias actuales', formulario)).toHaveTextContent('0.3 sco')
    expect(valorDe('Existencias resultantes', formulario)).toHaveTextContent('Sin calcular')
    await usuario.type(within(formulario).getByLabelText('Cantidad que sale (sco)'), '0.1')
    // 0.3 − 0.1 en coma flotante sería 0.19999999999999998.
    expect(valorDe('Sale', formulario)).toHaveTextContent('−0.1 sco')
    expect(valorDe('Existencias resultantes', formulario)).toHaveTextContent('0.2 sco')
  })

  it('una salida mayor que las existencias se bloquea en el navegador y no se envía', async () => {
    const espia = simularApi(rutasProducto(() => productoDetalle()))
    const usuario = renderizarEn()
    await esperarFicha()
    const formulario = await abrirOperacion(usuario, 'Registrar salida', 'Registrar salida')

    await usuario.type(within(formulario).getByLabelText('Cantidad que sale (sco)'), '21.0001')
    await usuario.type(within(formulario).getByLabelText('Motivo'), 'Merma')
    expect(valorDe('Existencias resultantes', formulario)).toHaveTextContent('No alcanzan')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar salida' }))

    expect(within(formulario).getByText('La salida supera las existencias registradas (21 sco).')).toBeInTheDocument()
    expect(within(formulario).getByLabelText('Cantidad que sale (sco)')).toHaveAttribute('aria-invalid', 'true')
    expect(llamadasA(espia, 'POST /api/v1/productos/5/movimientos')).toHaveLength(0)
  })

  it('sacar exactamente las existencias sí se permite (resultante 0)', async () => {
    simularApi(rutasProducto(() => productoDetalle()))
    const usuario = renderizarEn()
    await esperarFicha()
    const formulario = await abrirOperacion(usuario, 'Registrar salida', 'Registrar salida')
    await usuario.type(within(formulario).getByLabelText('Cantidad que sale (sco)'), '21')
    expect(valorDe('Existencias resultantes', formulario)).toHaveTextContent('0 sco')
  })

  it('valida cantidad positiva y motivo antes de enviar', async () => {
    const espia = simularApi(rutasProducto(() => productoDetalle()))
    const usuario = renderizarEn()
    await esperarFicha()
    const formulario = await abrirOperacion(usuario, 'Registrar salida', 'Registrar salida')
    await usuario.type(within(formulario).getByLabelText('Cantidad que sale (sco)'), '0')
    await usuario.type(within(formulario).getByLabelText('Motivo'), 'ab')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar salida' }))
    expect(within(formulario).getByText('Debe ser mayor que 0.')).toBeInTheDocument()
    expect(within(formulario).getByText('Escribe al menos 3 caracteres.')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/productos/5/movimientos')).toHaveLength(0)
  })

  it('una salida correcta envía tipo, cantidad como texto y motivo, y recarga la ficha', async () => {
    let actual = productoDetalle()
    const registrar: Manejador = () => {
      actual = productoDetalle({ existencias: '19.5000' })
      return respuestaJson(resultadoMovimiento(), 201)
    }
    const espia = simularApi(rutasProducto(() => actual, { 'POST /api/v1/productos/5/movimientos': registrar }))
    const usuario = renderizarEn()
    await esperarFicha()
    const movimientosAntes = llamadasA(espia, 'GET /api/v1/productos/5/movimientos').length
    const formulario = await abrirOperacion(usuario, 'Registrar salida', 'Registrar salida')

    const cantidad = within(formulario).getByLabelText('Cantidad que sale (sco)')
    await usuario.type(within(formulario).getByLabelText('Motivo'), '  Consumo en obra  ')
    // "1,250" tal como lo muestra la ficha (miles) no se toma como 1.25: se rechaza sin enviar.
    await usuario.type(cantidad, '1,250')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar salida' }))
    expect(
      within(formulario).getByText('Usa punto para los decimales (12.5) y no escribas separador de miles.'),
    ).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/productos/5/movimientos')).toHaveLength(0)

    await usuario.clear(cantidad)
    await usuario.type(cantidad, '1.5')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar salida' }))

    expect(await screen.findByText('Salida registrada')).toBeInTheDocument()
    const [envio] = llamadasA(espia, 'POST /api/v1/productos/5/movimientos')
    expect(envio.cuerpo).toEqual({ tipo: 'SALIDA', cantidad: '1.5', motivo: 'Consumo en obra' })
    expect(screen.queryByRole('form', { name: 'Registrar salida' })).not.toBeInTheDocument()

    // Recarga: la ficha y los movimientos se vuelven a pedir y muestran lo que diga el backend.
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Existencias' })).getByText('19.5')).toBeInTheDocument())
    expect(llamadasA(espia, 'GET /api/v1/productos/5')).toHaveLength(2)
    await waitFor(() =>
      expect(llamadasA(espia, 'GET /api/v1/productos/5/movimientos').length).toBeGreaterThan(movimientosAntes),
    )
  })

  it('el ajuste por conteo envía conteo_fisico y muestra la diferencia', async () => {
    const espia = simularApi(
      rutasProducto(() => productoDetalle(), {
        'POST /api/v1/productos/5/movimientos': () =>
          respuestaJson(resultadoMovimiento({ tipo: 'AJUSTE', cantidad: '-3.0000', existencias_posterior: '18.0000' }), 201),
      }),
    )
    const usuario = renderizarEn()
    await esperarFicha()
    const formulario = await abrirOperacion(usuario, 'Ajustar por conteo', 'Ajustar por conteo físico')

    await usuario.type(within(formulario).getByLabelText('Conteo físico (sco)'), '18')
    expect(valorDe('Diferencia', formulario)).toHaveTextContent('−3 sco')
    expect(valorDe('Existencias resultantes', formulario)).toHaveTextContent('18 sco')
    await usuario.type(within(formulario).getByLabelText('Motivo'), 'Conteo mensual')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar ajuste' }))

    expect(await screen.findByText('Ajuste registrado')).toBeInTheDocument()
    const [envio] = llamadasA(espia, 'POST /api/v1/productos/5/movimientos')
    expect(envio.cuerpo).toEqual({ tipo: 'AJUSTE', conteo_fisico: '18', motivo: 'Conteo mensual' })
  })

  it('si el backend responde 409, se muestra su mensaje y el diálogo sigue abierto', async () => {
    const mensaje = 'La salida supera las existencias registradas (0.5 sco). No se aplicó ningún cambio.'
    simularApi(
      rutasProducto(() => productoDetalle(), {
        'POST /api/v1/productos/5/movimientos': () => respuestaJson({ detail: mensaje }, 409),
      }),
    )
    const usuario = renderizarEn()
    await esperarFicha()
    const formulario = await abrirOperacion(usuario, 'Registrar salida', 'Registrar salida')
    await usuario.type(within(formulario).getByLabelText('Cantidad que sale (sco)'), '1')
    await usuario.type(within(formulario).getByLabelText('Motivo'), 'Venta de mostrador')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar salida' }))

    expect(await within(formulario).findByText(mensaje)).toBeInTheDocument()
    expect(within(formulario).getByText('No se registró el movimiento')).toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Registrar salida' })).toBeInTheDocument()
  })
})

describe('Detalle de producto: desactivar', () => {
  it('desactivar pide confirmación y envía PATCH {activo:false}', async () => {
    let actual = productoDetalle()
    const espia = simularApi(
      rutasProducto(() => actual, {
        'PATCH /api/v1/productos/5': () => {
          actual = productoDetalle({ activo: false, estado_existencias: 'INACTIVO' })
          return respuestaJson(actual)
        },
      }),
    )
    const usuario = renderizarEn()
    await esperarFicha()

    await usuario.click(screen.getByRole('button', { name: 'Desactivar' }))
    expect(await screen.findByRole('heading', { name: 'Desactivar producto' })).toBeInTheDocument()
    // Hasta confirmar no se envía nada.
    expect(llamadasA(espia, 'PATCH /api/v1/productos/5')).toHaveLength(0)
    await usuario.click(screen.getByRole('button', { name: 'Desactivar producto' }))

    // Aviso de éxito y, tras recargar, la alerta de producto desactivado.
    expect((await screen.findAllByText('Producto desactivado')).length).toBeGreaterThan(0)
    expect(llamadasA(espia, 'PATCH /api/v1/productos/5').map((l) => l.cuerpo)).toEqual([{ activo: false }])
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Registrar salida' })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Reactivar' })).toBeInTheDocument()
  })

  it('cancelar la confirmación no envía nada', async () => {
    const espia = simularApi(rutasProducto(() => productoDetalle()))
    const usuario = renderizarEn()
    await esperarFicha()
    await usuario.click(screen.getByRole('button', { name: 'Desactivar' }))
    await usuario.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('heading', { name: 'Desactivar producto' })).not.toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/productos/5')).toHaveLength(0)
  })

  it('un producto inactivo no ofrece registrar salidas ni ajustes', async () => {
    simularApi(rutasProducto(() => productoDetalle({ activo: false, estado_existencias: 'INACTIVO' })))
    renderizarEn()
    await esperarFicha()
    expect(screen.queryByRole('button', { name: 'Registrar salida' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajustar por conteo' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reactivar' })).toBeInTheDocument()
    expect(screen.getByText('Producto desactivado')).toBeInTheDocument()
  })
})

describe('Detalle de producto: diálogo mientras se registra', () => {
  it('Esc no cierra el diálogo mientras la salida está en curso; al terminar se cierra solo', async () => {
    let responder: (respuesta: Response) => void = () => {}
    const pendiente: Manejador = () => new Promise<Response>((resolver) => (responder = resolver))
    simularApi(rutasProducto(() => productoDetalle(), { 'POST /api/v1/productos/5/movimientos': pendiente }))
    const usuario = renderizarEn()
    await esperarFicha()
    const formulario = await abrirOperacion(usuario, 'Registrar salida', 'Registrar salida')
    await usuario.type(within(formulario).getByLabelText('Cantidad que sale (sco)'), '1')
    await usuario.type(within(formulario).getByLabelText('Motivo'), 'Consumo en obra')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar salida' }))

    await usuario.keyboard('{Escape}')
    expect(screen.getByRole('form', { name: 'Registrar salida' })).toBeInTheDocument()

    responder(respuestaJson(resultadoMovimiento(), 201))
    expect(await screen.findByText('Salida registrada')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Registrar salida' })).not.toBeInTheDocument()
  })
})
