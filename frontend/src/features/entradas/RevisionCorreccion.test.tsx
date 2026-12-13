import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import {
  coincidenciaProducto,
  entradaDetalle,
  entradaLista,
  lineaEntrada,
  lineaLista,
  resultadoConfirmacion,
  variacionCosto,
} from '../../test/datosEntradas'
import { productoResumen, proveedor } from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, PAGINA_VACIA, simularApi, type TablaApi } from '../../test/simularApi'
import type { EntradaDetalle } from '../../types/entradas'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

/**
 * Corrección y confirmación de una entrada (RF-28 a RF-34).
 *
 * Lo que se comprueba aquí, una y otra vez, es que la pantalla **no decide nada por su
 * cuenta**: cada corrección es una petición al backend, lo que se previsualiza es lo que
 * el backend devolvió, y el botón de confirmar sigue a `puede_confirmarse`, no a una
 * validación paralela del navegador.
 */

function renderizar(ruta = '/entradas/1') {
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

const conEntrada = (entrada: EntradaDetalle, extra: TablaApi = {}): TablaApi => ({
  'GET /api/v1/entradas/1': () => respuestaJson(entrada),
  'GET /api/v1/proveedores': () =>
    respuestaJson({ ...PAGINA_VACIA, elementos: [proveedor()], total: 1 }),
  'GET /api/v1/unidades': () => respuestaJson([{ id: 2, nombre: 'Saco', abreviatura: 'sco', activo: true }]),
  ...extra,
})

const principal = () => screen.getByRole('main')

/** Espera a que la pantalla esté cargada y corregible. */
async function cargada() {
  await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })
  return screen.getByLabelText('N.º de factura')
}

describe('Corrección de una entrada en revisión', () => {
  it('selecciona la promoción detectada usando la clasificación efectiva del backend', async () => {
    simularApi(conEntrada(entradaLista({ lineas: [lineaLista({
      promocion_sugerida: true, tipo_costo: null, tipo_costo_efectivo: 'PROMOCIONAL',
    })] })))
    renderizar()
    const clasificacion = await screen.findByLabelText('Clasificación de la línea 1')
    expect(clasificacion).toHaveValue('PROMOCIONAL')
    expect(clasificacion).toHaveAttribute('title', expect.stringContaining('Promoción detectada'))
  })

  it('permite corregir una promoción detectada a costo normal', async () => {
    const entrada = entradaLista({ lineas: [lineaLista({
      promocion_sugerida: true, tipo_costo: null, tipo_costo_efectivo: 'PROMOCIONAL',
    })] })
    const corregida = entradaLista({ lineas: [lineaLista({
      promocion_sugerida: true, tipo_costo: 'NORMAL', tipo_costo_efectivo: 'NORMAL',
    })] })
    const espia = simularApi(conEntrada(entrada, {
      'PATCH /api/v1/entradas/1/lineas/1': () => respuestaJson(corregida),
    }))
    const usuario = renderizar()
    await usuario.selectOptions(await screen.findByLabelText('Clasificación de la línea 1'), 'NORMAL')
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toEqual({ tipo_costo: 'NORMAL' })
    expect(screen.getByLabelText('Clasificación de la línea 1')).toHaveValue('NORMAL')
  })

  it('adjunta una factura a la entrada manual sin ofrecer lectura con IA', async () => {
    const manual = entradaLista({ origen: 'MANUAL', archivo: null, factura: null })
    const adjunta = { ...manual, archivo: entradaDetalle().archivo }
    const espia = simularApi(conEntrada(manual, {
      'POST /api/v1/entradas/1/archivo': () => respuestaJson(adjunta),
      'GET /api/v1/entradas/1': () => respuestaJson(llamadasA(espia, 'POST /api/v1/entradas/1/archivo').length ? adjunta : manual),
    }))
    const usuario = renderizar()
    await screen.findByRole('button', { name: 'Adjuntar factura' })
    expect(screen.queryByRole('button', { name: /Leer con IA/i })).not.toBeInTheDocument()
    await usuario.upload(screen.getByLabelText('Factura en PDF, JPEG o PNG'), new File(['%PDF-1.4'], 'respaldo.pdf', { type: 'application/pdf' }))
    await screen.findByRole('button', { name: 'Sustituir documento' })
    expect(screen.queryByRole('button', { name: /leer con IA/i })).not.toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/procesar')).toHaveLength(0)
  })

  it('muestra y actualiza subtotal, impuesto del 7 % y total de la entrada manual', async () => {
    const manual = entradaLista({ origen: 'MANUAL', archivo: null, factura: null,
      totales_manual: { subtotal: '100.00', impuesto: '7.00', total: '107.00', tasa_impuesto: '7.00' },
    })
    simularApi(conEntrada(manual, {
      'PATCH /api/v1/entradas/1/lineas/1': () => respuestaJson({ ...manual,
        totales_manual: { subtotal: '50.00', impuesto: '3.50', total: '53.50', tasa_impuesto: '7.00' },
      }),
    }))
    const usuario = renderizar()
    await screen.findByLabelText('Motivo de la entrada')
    const totales = screen.getByLabelText('Importes de la entrada')
    expect(within(totales).getByText('Impuesto (7 %)')).toBeInTheDocument()
    expect(within(totales).getByText('$107.00')).toBeInTheDocument()
    const cantidad = screen.getByLabelText('Cantidad de la línea 1')
    await usuario.clear(cantidad)
    await usuario.type(cantidad, '5')
    await usuario.tab()
    expect(await within(totales).findByText('$53.50')).toBeInTheDocument()
    expect(within(totales).getByText('$3.50')).toBeInTheDocument()
    expect(screen.queryByLabelText('N.º de factura')).not.toBeInTheDocument()
  })

  it('permite elegir la unidad del catálogo y vuelve a pedir el factor cuando cambia', async () => {
    const espia = simularApi(conEntrada(entradaLista(), {
      'GET /api/v1/unidades': () => respuestaJson([
        { id: 2, nombre: 'Saco', abreviatura: 'sco', activo: true },
        { id: 3, nombre: 'Caja', abreviatura: 'cja', activo: true },
        { id: 4, nombre: 'Medida antigua', abreviatura: 'ant', activo: false },
      ]),
      'PATCH /api/v1/entradas/1/lineas/1': () => respuestaJson(entradaLista({
        lineas: [lineaLista({ unidad: 'cja', factor_conversion: null, factor_efectivo: null })],
      })),
    }))
    const usuario = renderizar()
    await cargada()
    const selector = screen.getByRole('combobox', { name: 'Medida de la línea 1' })
    expect(await within(selector).findByRole('option', { name: 'Caja (cja)' })).toBeInTheDocument()
    expect(within(selector).queryByRole('option', { name: /Medida antigua/ })).not.toBeInTheDocument()
    await usuario.selectOptions(selector, 'cja')
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toEqual({ unidad: 'cja', factor_conversion: null })
    expect(selector).toHaveValue('cja')
    expect(screen.getByLabelText('Unidades por medida de la línea 1')).toHaveAttribute('placeholder', 'Confirma')
  })

  it('mantiene la unidad original si el servidor rechaza el cambio', async () => {
    simularApi(conEntrada(entradaLista(), {
      'GET /api/v1/unidades': () => respuestaJson([
        { id: 2, nombre: 'Saco', abreviatura: 'sco', activo: true },
        { id: 3, nombre: 'Caja', abreviatura: 'cja', activo: true },
      ]),
      'PATCH /api/v1/entradas/1/lineas/1': () => respuestaJson({ detail: 'No se pudo cambiar la medida.' }, 422),
    }))
    const usuario = renderizar()
    await cargada()
    const selector = screen.getByRole('combobox', { name: 'Medida de la línea 1' })
    await within(selector).findByRole('option', { name: 'Caja (cja)' })
    await usuario.selectOptions(selector, 'cja')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cambiar la medida.')
    expect(selector).toHaveValue('sco')
  })

  it.each([true, false])('filtra los productos solo cuando hay proveedor elegido: %s', async (conProveedor) => {
    const propio = productoResumen({ nombre: 'Producto del proveedor' })
    const otro = productoResumen({ id: 6, codigo_interno: 'OTRO-001', nombre: 'Producto de otro proveedor' })
    const espia = simularApi(conEntrada(entradaDetalle(), {
      'GET /api/v1/productos': (_opciones, consulta) => respuestaJson({
        ...PAGINA_VACIA,
        elementos: consulta.get('proveedor_id') === '7' ? [propio] : [propio, otro],
        total: consulta.get('proveedor_id') === '7' ? 1 : 2,
      }),
    }))
    const usuario = renderizar('/entradas/nueva')
    await screen.findByRole('heading', { name: 'Nueva entrada manual' })
    if (conProveedor) {
      await usuario.click(screen.getByRole('button', { name: 'Elegir del catálogo' }))
      const proveedorDialogo = await screen.findByRole('dialog')
      await usuario.click(await within(proveedorDialogo).findByRole('button', { name: /Ferretería El Clavo/ }))
    }
    await usuario.click(screen.getByRole('button', { name: 'Añadir producto' }))
    const dialogo = await screen.findByRole('dialog')
    await within(dialogo).findByRole('button', { name: /Producto del proveedor/ })
    expect(llamadasA(espia, 'GET /api/v1/productos').at(-1)?.consulta.get('proveedor_id')).toBe(conProveedor ? '7' : null)
    expect(within(dialogo).queryByRole('button', { name: /Producto de otro proveedor/ }) !== null).toBe(!conProveedor)
    if (conProveedor) {
      await usuario.type(within(dialogo).getByLabelText('Buscar un producto por código o nombre'), 'Producto')
      await usuario.click(await within(dialogo).findByRole('button', { name: 'Limpiar búsqueda' }))
      expect(llamadasA(espia, 'GET /api/v1/productos').at(-1)?.consulta.get('proveedor_id')).toBe('7')
      await usuario.click(within(dialogo).getByRole('button', { name: 'Cerrar' }))
      await usuario.click(screen.getByRole('button', { name: 'Quitar' }))
      await usuario.click(screen.getByRole('button', { name: 'Añadir producto' }))
      const completo = await screen.findByRole('dialog')
      expect(await within(completo).findByRole('button', { name: /Producto de otro proveedor/ })).toBeInTheDocument()
      expect(llamadasA(espia, 'GET /api/v1/productos').at(-1)?.consulta.get('proveedor_id')).toBeNull()
    }
  })

  it('abrir una entrada manual y volver no crea registros', async () => {
    const espia = simularApi(conEntrada(entradaDetalle(), {
      'GET /api/v1/entradas': () => respuestaJson(PAGINA_VACIA),
    }))
    const usuario = renderizar('/entradas')
    await usuario.click(await screen.findByRole('button', { name: 'Entrada manual' }))
    await screen.findByRole('heading', { name: 'Nueva entrada manual' })
    await usuario.type(screen.getByLabelText('Motivo de la entrada'), 'Material recibido')
    await usuario.tab()
    expect(llamadasA(espia, 'POST /api/v1/entradas/manual')).toHaveLength(0)
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/NaN')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Confirmar la entrada' })).not.toBeInTheDocument()
    await usuario.click(within(principal()).getByRole('link', { name: 'Entradas de inventario' }))
    await screen.findByRole('button', { name: 'Entrada manual' })
    expect(llamadasA(espia, 'POST /api/v1/entradas/manual')).toHaveLength(0)
  })

  it.each([false, true])('guarda la entrada manual con su primer producto (respaldo: %s)', async (conRespaldo) => {
    const espia = simularApi(conEntrada(entradaDetalle({ origen: 'MANUAL', archivo: null, factura: null }), {
      'GET /api/v1/productos': () => respuestaJson({ ...PAGINA_VACIA, elementos: [productoResumen()], total: 1 }),
      'POST /api/v1/entradas/manual': () => respuestaJson(entradaDetalle({ origen: 'MANUAL', archivo: null, factura: null }), 201),
      'POST /api/v1/entradas/1/archivo': () => respuestaJson(entradaDetalle({ origen: 'MANUAL' })),
    }))
    const usuario = renderizar('/entradas/nueva')
    await screen.findByRole('heading', { name: 'Nueva entrada manual' })
    if (conRespaldo) {
      await usuario.upload(screen.getByLabelText('Factura en PDF, JPEG o PNG'), new File(['%PDF-1.4'], 'respaldo.pdf', { type: 'application/pdf' }))
      expect(screen.getByText(/respaldo.pdf. Se adjuntará/)).toBeInTheDocument()
      expect(llamadasA(espia, 'POST /api/v1/entradas/1/archivo')).toHaveLength(0)
    }
    await usuario.type(screen.getByLabelText('Motivo de la entrada'), 'Compra de material')
    await usuario.tab()
    await usuario.click(screen.getByRole('button', { name: 'Elegir del catálogo' }))
    let dialogo = await screen.findByRole('dialog')
    await usuario.click(await within(dialogo).findByRole('button', { name: /Ferretería El Clavo/ }))
    await usuario.click(screen.getByRole('button', { name: 'Añadir producto' }))
    dialogo = await screen.findByRole('dialog')
    await usuario.click(await within(dialogo).findByRole('button', { name: /CEM-001/ }))
    await usuario.type(within(dialogo).getByLabelText('Cantidad recibida (sco)'), '3')
    await usuario.type(within(dialogo).getByLabelText('Costo por sco ($)'), '5')
    expect(llamadasA(espia, 'POST /api/v1/entradas/manual')).toHaveLength(0)
    await usuario.click(within(dialogo).getByRole('button', { name: 'Añadir a la entrada' }))
    await screen.findByRole('heading', { name: 'Entrada n.º 1' })
    expect(llamadasA(espia, 'POST /api/v1/entradas/manual')).toHaveLength(1)
    expect(llamadasA(espia, 'POST /api/v1/entradas/manual')[0].cuerpo).toMatchObject({
      motivo: 'Compra de material', proveedor_id: 7,
      lineas: [{ producto_id: 5, cantidad: '3', costo_unitario: '5' }],
    })
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/lineas')).toHaveLength(0)
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/archivo')).toHaveLength(conRespaldo ? 1 : 0)
  })

  it('permite elegir proveedor y añadir metros desde el catálogo en una entrada manual', async () => {
    const producto = productoResumen({ unidad_base: { id: 4, nombre: 'Metro', abreviatura: 'm', activo: true } })
    const manual = entradaDetalle({ origen: 'MANUAL', archivo: null, factura: null, lineas: [] })
    const espia = simularApi(conEntrada(manual, {
      'GET /api/v1/productos': () => respuestaJson({ ...PAGINA_VACIA, elementos: [producto], total: 1 }),
      'POST /api/v1/entradas/1/lineas': () => respuestaJson(manual),
      'PATCH /api/v1/entradas/1': () => respuestaJson({ ...manual, proveedor: proveedor() }),
    }))
    const usuario = renderizar()
    await screen.findByLabelText('Motivo de la entrada')
    expect(screen.queryByRole('button', { name: 'Cargar factura' })).not.toBeInTheDocument()
    // El número es opcional y, sin él, no hay fecha que escribir (RN-10).
    expect(screen.getByLabelText('N.º de factura (opcional)')).toBeInTheDocument()
    expect(screen.getByLabelText('Fecha de la factura (opcional)')).toBeDisabled()
    await usuario.click(screen.getByRole('button', { name: 'Elegir del catálogo' }))
    let dialogo = await screen.findByRole('dialog')
    await usuario.click(await within(dialogo).findByRole('button', { name: /Ferretería El Clavo/ }))
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1')[0].cuerpo).toEqual({ proveedor_id: 7, proveedor_nuevo: null })

    await usuario.click(screen.getByRole('button', { name: 'Añadir producto' }))
    dialogo = await screen.findByRole('dialog')
    await usuario.click(await within(dialogo).findByRole('button', { name: /CEM-001/ }))
    await usuario.click(within(dialogo).getByRole('button', { name: 'Añadir a la entrada' }))
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/lineas')).toHaveLength(0)
    expect(within(dialogo).getByText('Escribe la cantidad que recibiste.')).toBeInTheDocument()
    // La cantidad se cuenta en piezas, también en metros (decisión de la dirección).
    await usuario.type(within(dialogo).getByLabelText('Cantidad recibida (m)'), '100.5')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Añadir a la entrada' }))
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/lineas')).toHaveLength(0)
    expect(within(dialogo).getByText('Escribe un número entero, por ejemplo 12.')).toBeInTheDocument()
    await usuario.clear(within(dialogo).getByLabelText('Cantidad recibida (m)'))
    await usuario.type(within(dialogo).getByLabelText('Cantidad recibida (m)'), '100')
    await usuario.type(within(dialogo).getByLabelText('Costo por m ($)'), '2.25')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Añadir a la entrada' }))
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/lineas')[0].cuerpo).toEqual({
      producto_id: 5, descripcion: producto.nombre, codigo: 'CEM-001', cantidad: '100',
      unidad: 'm', factor_conversion: '1', costo_unitario: '2.25', descuento: '0', tipo_costo: 'NORMAL',
    })
  })

  it('cerrar el catálogo de la entrada manual no crea líneas vacías', async () => {
    const espia = simularApi(conEntrada(entradaDetalle({ origen: 'MANUAL', archivo: null, factura: null, lineas: [] })))
    const usuario = renderizar()
    await screen.findByLabelText('Motivo de la entrada')
    await usuario.click(screen.getByRole('button', { name: 'Añadir producto' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cerrar' }))
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/lineas')).toHaveLength(0)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('corrige un dato de la factura al salir del campo, sin tocar el resto (RF-28)', async () => {
    const espia = simularApi(
      conEntrada(entradaDetalle(), {
        'PATCH /api/v1/entradas/1': () => respuestaJson(entradaDetalle()),
      }),
    )
    const usuario = renderizar()
    const numero = await cargada()

    await usuario.clear(numero)
    await usuario.type(numero, 'A-00124')
    // Mientras no se sale del campo no se guarda nada.
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1')).toHaveLength(0)
    await usuario.tab()

    const llamadas = llamadasA(espia, 'PATCH /api/v1/entradas/1')
    expect(llamadas).toHaveLength(1)
    // Solo el campo corregido: un PATCH parcial no reenvía la factura entera.
    expect(llamadas[0].cuerpo).toEqual({ numero: 'A-00124' })
  })

  it('un campo que se deja vacío se envía como null, no como cero (PRD §8.1)', async () => {
    const espia = simularApi(
      conEntrada(entradaDetalle(), { 'PATCH /api/v1/entradas/1': () => respuestaJson(entradaDetalle()) }),
    )
    const usuario = renderizar()
    await cargada()

    const fecha = screen.getByLabelText('Fecha')
    await usuario.clear(fecha)
    await usuario.tab()

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1')[0].cuerpo).toEqual({ fecha: null })
  })

  it('el subtotal, el impuesto y el total se muestran calculados y no se pueden escribir', async () => {
    simularApi(conEntrada(entradaDetalle()))
    renderizar()
    await cargada()

    for (const nombre of ['Subtotal', 'Impuesto', 'Total']) {
      expect(screen.queryByRole('textbox', { name: nombre })).not.toBeInTheDocument()
    }
    expect(within(principal()).getByText('$181.90')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Descuento' })).toBeInTheDocument()
  })

  it('no se envía un valor que la propia pantalla sabe inválido (AGENTS §6)', async () => {
    const espia = simularApi(conEntrada(entradaDetalle()))
    const usuario = renderizar()
    await cargada()

    const cantidad = screen.getByLabelText('Cantidad de la línea 1')
    await usuario.clear(cantidad)
    await usuario.type(cantidad, '1,5')
    await usuario.tab()

    expect(await screen.findByText(/Usa punto para los decimales/)).toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')).toHaveLength(0)
  })

  it('previsualiza lo que entraría y la variación de costo que devuelve el backend (RF-32)', async () => {
    simularApi(
      conEntrada(
        entradaLista({
          lineas: [
            lineaLista({
              cantidad: '2.0000',
              unidad: 'caja',
              factor_conversion: '12.000000',
              costo_unitario: '144.0000',
              cantidad_base: '24.0000',
              costo_neto: '12.0000',
              variacion: variacionCosto({
                costo_anterior: '10.0000',
                costo_nuevo: '12.0000',
                diferencia: '2.0000',
                porcentaje: '20.00',
              }),
              existencias_anterior: '100.0000',
              existencias_resultantes: '124.0000',
            }),
          ],
        }),
      ),
    )
    const usuario = renderizar()
    await cargada()

    // Dos cajas de doce son 24 unidades base, no 2 (RN-05, CP-11). Lo que entra y el
    // costo neto van en el renglón; el costo habitual y las existencias, al desplegarlo.
    expect(within(principal()).getByText('entran 24 sco')).toBeInTheDocument()
    expect(within(principal()).getByText('neto $12.00')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Ver los detalles de la línea 1' }))

    expect(within(principal()).getByText('Sube +20 %')).toBeInTheDocument()
    expect(within(principal()).getByText('124')).toBeInTheDocument()
  })

  it('el renglón marca que el costo subió, y la marca abre el detalle (RF-32, RF-40)', async () => {
    simularApi(
      conEntrada(
        entradaLista({
          lineas: [
            lineaLista({
              variacion: variacionCosto({
                costo_anterior: '10.0000',
                costo_nuevo: '12.0000',
                diferencia: '2.0000',
                porcentaje: '20.00',
                sentido: 'AUMENTO',
              }),
            }),
          ],
        }),
      ),
    )
    const usuario = renderizar()
    await cargada()

    // Se ve en el renglón, sin abrir nada: la factura larga se recorre con la vista.
    const marca = screen.getByRole('button', {
      name: 'Costo de la línea 1: sube +20 % sobre el costo habitual. Ver el detalle',
    })
    expect(marca).toBeInTheDocument()

    await usuario.click(marca)

    // Y el detalle da las cuatro cifras, con el camino al historial del producto (RF-43).
    expect(within(principal()).getByText('Costo anterior')).toBeInTheDocument()
    expect(within(principal()).getByText('$10.00')).toBeInTheDocument()
    expect(within(principal()).getByText('$12.00')).toBeInTheDocument()
    expect(within(principal()).getByText('+$2.00')).toBeInTheDocument()
    expect(within(principal()).getByText('Sube +20 %')).toBeInTheDocument()
    expect(
      within(principal()).getByRole('link', { name: 'Ver el historial de costos' }),
    ).toHaveAttribute('href', '/productos/3#titulo-variaciones-costo')
  })

  it('el costo que no se movió no lleva marca: la fila callada ya lo dice', async () => {
    simularApi(
      conEntrada(
        entradaLista({
          lineas: [
            lineaLista({
              variacion: variacionCosto({
                costo_anterior: '8.5000',
                costo_nuevo: '8.5000',
                diferencia: '0.0000',
                porcentaje: '0.00',
                sentido: 'IGUAL',
              }),
            }),
          ],
        }),
      ),
    )
    renderizar()
    await cargada()

    expect(
      within(principal()).queryByRole('button', { name: /Ver el detalle/ }),
    ).not.toBeInTheDocument()
  })

  it('sin costo anterior el renglón dice «Nuevo» y el detalle, «Primer costo»', async () => {
    simularApi(
      conEntrada(
        entradaLista({
          lineas: [
            lineaLista({
              variacion: variacionCosto({
                costo_anterior: null,
                diferencia: null,
                porcentaje: null,
                sentido: 'SIN_REFERENCIA',
              }),
            }),
          ],
        }),
      ),
    )
    const usuario = renderizar()
    await cargada()

    const marca = screen.getByRole('button', {
      name: 'Costo de la línea 1: sin costo anterior registrado. Ver el detalle',
    })
    await usuario.click(marca)

    expect(within(principal()).getByText('Primer costo')).toBeInTheDocument()
    expect(within(principal()).getByText('Sin registrar')).toBeInTheDocument()
  })

  it('sin costo anterior el porcentaje es N/D, nunca un 0 % inventado (RN-13, CP-10)', async () => {
    simularApi(
      conEntrada(
        entradaLista({
          lineas: [
            lineaLista({
              variacion: variacionCosto({
                costo_anterior: null,
                diferencia: null,
                porcentaje: null,
                sentido: 'SIN_REFERENCIA',
              }),
            }),
          ],
        }),
      ),
    )
    const usuario = renderizar()
    await cargada()
    await usuario.click(screen.getByRole('button', { name: 'Ver los detalles de la línea 1' }))

    expect(within(principal()).getByText('Primer costo')).toBeInTheDocument()
    expect(within(principal()).getByText('Sin registrar')).toBeInTheDocument()
    expect(within(principal()).queryByText(/0 %/)).not.toBeInTheDocument()
  })

  it('excluir una línea la deja en la factura y lo dice (RF-30)', async () => {
    const espia = simularApi(
      conEntrada(entradaLista(), {
        'PATCH /api/v1/entradas/1/lineas/1': () =>
          respuestaJson(entradaLista({ lineas: [lineaLista({ incluido: false })] })),
      }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Excluir la línea 1 de la entrada' }))

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toEqual({ incluido: false })
    expect(await screen.findByText('Excluida')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Ver los detalles de la línea 1' }))
    expect(
      within(principal()).getByText('Esta línea se queda en la factura y no moverá existencias ni costos.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Incluir la línea 1 en la entrada' })).toBeInTheDocument()
  })

  it('una línea leída de la factura no se puede borrar, solo excluir (RF-30)', async () => {
    simularApi(conEntrada(entradaLista({ lineas: [lineaLista({ leida: true })] })))
    renderizar()
    await cargada()

    expect(screen.queryByRole('button', { name: 'Borrar la línea 1' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Excluir la línea 1 de la entrada' })).toBeInTheDocument()
  })

  it('una línea escrita a mano sí se borra', async () => {
    const espia = simularApi(
      conEntrada(entradaLista({ lineas: [lineaLista({ leida: false })] }), {
        'DELETE /api/v1/entradas/1/lineas/1': () => respuestaJson(entradaLista({ lineas: [] })),
      }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Borrar la línea 1' }))

    expect(llamadasA(espia, 'DELETE /api/v1/entradas/1/lineas/1')).toHaveLength(1)
    expect(await screen.findByText(/Esta entrada todavía no tiene líneas/)).toBeInTheDocument()
  })

  it('asocia la línea a un producto del catálogo (RF-28)', async () => {
    const espia = simularApi(
      conEntrada(entradaDetalle(), {
        'GET /api/v1/productos': () =>
          respuestaJson({ ...PAGINA_VACIA, elementos: [productoResumen()], total: 1 }),
        'PATCH /api/v1/entradas/1/lineas/1': () => respuestaJson(entradaLista()),
      }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Elegir el producto de la línea 1' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.click(await within(dialogo).findByRole('button', { name: /CEM-001/ }))

    // La propuesta de producto nuevo se descarta al elegir uno del catálogo: son
    // excluyentes, y así lo exige también la base de datos.
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toEqual({
      producto_id: 5,
      producto_nuevo: null,
    })
  })

  it('deja elegir del catálogo sin escribir cuando lo leído no coincide con nada', async () => {
    // El código de la factura no está en el catálogo: antes la lista salía vacía y solo se
    // llegaba al resto escribiendo, que es justo lo que no se sabe cuando la factura nombra
    // el producto de otra manera.
    const espia = simularApi(
      conEntrada(entradaDetalle(), {
        'GET /api/v1/productos': (_opciones, consulta) =>
          respuestaJson(
            consulta.get('busqueda')
              ? PAGINA_VACIA
              : {
                  ...PAGINA_VACIA,
                  elementos: [productoResumen(), productoResumen({ id: 6, codigo_interno: 'ARE-002', nombre: 'Arena fina' })],
                  total: 2,
                },
          ),
        'PATCH /api/v1/entradas/1/lineas/1': () => respuestaJson(entradaLista()),
      }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Elegir el producto de la línea 1' }))
    const dialogo = await screen.findByRole('dialog')
    expect(await within(dialogo).findByText(/Ningún producto del catálogo coincide/)).toBeInTheDocument()

    await usuario.click(within(dialogo).getByRole('button', { name: 'Ver todo el catálogo' }))

    await usuario.click(await within(dialogo).findByRole('button', { name: /ARE-002/ }))

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toEqual({
      producto_id: 6,
      producto_nuevo: null,
    })
  })

  it('propone un producto nuevo que se creará al confirmar, no antes (RF-29)', async () => {
    const espia = simularApi(
      conEntrada(
        entradaDetalle({
          lineas: [lineaEntrada({ coincidencia: coincidenciaProducto({ tipo: 'NUEVO' }) })],
        }),
        {
          'GET /api/v1/entradas/1/lineas/1/codigo-previsto': () =>
            respuestaJson({ codigo: 'GEN-007' }),
          'PATCH /api/v1/entradas/1/lineas/1': () =>
            respuestaJson(
              entradaDetalle({
                lineas: [
                  lineaEntrada({
                    codigo_previsto: 'CEM-42',
                    producto_nuevo: {
                      codigo_interno: 'CEM-42',
                      nombre: 'Cemento gris 42.5 kg',
                      unidad_base_id: 2,
                    },
                  }),
                ],
              }),
            ),
        },
      ),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Elegir el producto de la línea 1' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.click(within(dialogo).getByRole('tab', { name: 'Registrar uno nuevo' }))
    expect(within(dialogo).getByText(/El producto se crea/)).toBeInTheDocument()
    expect(await within(dialogo).findByText('GEN-007')).toBeInTheDocument()
    await usuario.selectOptions(within(dialogo).getByLabelText('Medida base'), 'Saco (sco)')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Usar este producto nuevo' }))

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toEqual({
      producto_nuevo: {
        nombre: 'Cemento gris 42.5 kg',
        unidad_base_id: 2,
        categoria_id: null,
        punto_reorden: '0',
        codigo_proveedor: 'CEM-42',
      },
      producto_id: null,
    })
    // Al volver, la línea dice que ese producto se registrará.
    expect(await screen.findByText('Se registrará')).toBeInTheDocument()
  })

  it('sugiere Unidad cuando la factura indica und al registrar un producto nuevo', async () => {
    const espia = simularApi(
      conEntrada(
        entradaDetalle({ lineas: [lineaEntrada({ unidad: 'und' })] }),
        {
          'GET /api/v1/unidades': () =>
            respuestaJson([
              { id: 1, nombre: 'Unidad', abreviatura: 'und', activo: true },
              { id: 2, nombre: 'Saco', abreviatura: 'sco', activo: true },
            ]),
          'PATCH /api/v1/entradas/1/lineas/1': () => respuestaJson(entradaLista()),
        },
      ),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Elegir el producto de la línea 1' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.click(within(dialogo).getByRole('tab', { name: 'Registrar uno nuevo' }))

    expect(await within(dialogo).findByLabelText('Medida base')).toHaveValue('1')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Usar este producto nuevo' }))

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toMatchObject({
      producto_nuevo: { unidad_base_id: 1 },
    })
  })

  it('elige el proveedor de la entrada; la IA no lo asigna (RN-01, RF-28)', async () => {
    const espia = simularApi(
      conEntrada(entradaDetalle(), { 'PATCH /api/v1/entradas/1': () => respuestaJson(entradaLista()) }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Elegir del catálogo' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.click(await within(dialogo).findByRole('button', { name: /Ferretería El Clavo/ }))

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1')[0].cuerpo).toEqual({
      proveedor_id: 7,
      proveedor_nuevo: null,
    })
  })

  it('propone un proveedor nuevo que se registrará al confirmar (RF-29)', async () => {
    const espia = simularApi(
      conEntrada(entradaDetalle(), {
        'PATCH /api/v1/entradas/1': () =>
          respuestaJson(
            entradaDetalle({
              proveedor_nuevo: { nombre_comercial: 'Materiales del Istmo, S.A.', ruc: '8-NT-2-2024' },
            }),
          ),
      }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Registrar proveedor nuevo' }))
    const dialogo = await screen.findByRole('dialog')
    // El nombre y el RUC vienen de lo leído: no se teclean otra vez.
    expect(within(dialogo).getByLabelText('Nombre comercial')).toHaveValue('Materiales del Istmo, S.A.')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Usar este proveedor nuevo' }))

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1')[0].cuerpo).toEqual({
      proveedor_nuevo: {
        nombre_comercial: 'Materiales del Istmo, S.A.',
        ruc: '8-NT-2-2024',
        telefono: null,
        correo: null,
        direccion: null,
      },
      proveedor_id: null,
    })
    expect(await screen.findByText('Se registrará')).toBeInTheDocument()
  })

  it('añade una línea a mano (RF-31)', async () => {
    const espia = simularApi(
      conEntrada(entradaDetalle(), {
        'POST /api/v1/entradas/1/lineas': () =>
          respuestaJson(entradaDetalle({ lineas: [lineaEntrada(), lineaEntrada({ id: 2, orden: 2 })] })),
      }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Añadir una línea' }))

    expect(llamadasA(espia, 'POST /api/v1/entradas/1/lineas')[0].cuerpo).toEqual({ cantidad: '1' })
    expect(await screen.findByLabelText('Cantidad de la línea 2')).toBeInTheDocument()
  })
})

describe('Confirmación y cancelación de una entrada', () => {
  it('lista lo que falta y no deja confirmar hasta que el backend lo permite (RF-33)', async () => {
    simularApi(
      conEntrada(
        entradaDetalle({
          requisitos: [
            { mensaje: 'Elige el proveedor de la entrada.', linea_id: null },
            { mensaje: 'Línea sin producto: asóciala a un producto o registra uno nuevo.', linea_id: 1 },
          ],
          puede_confirmarse: false,
        }),
      ),
    )
    renderizar()
    await cargada()

    expect(within(principal()).getByText('Faltan datos para poder confirmar:')).toBeInTheDocument()
    expect(within(principal()).getByText('Elige el proveedor de la entrada.')).toBeInTheDocument()
    // Lo que falta en una línea se resume señalándola: su tarjeta ya enseña los huecos,
    // y una factura larga llenaría el panel de puntos repetidos.
    expect(within(principal()).getByText('Completa los datos de la línea 1.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar la entrada' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('confirmar pide confirmación y resume lo que se registró (RF-33)', async () => {
    const espia = simularApi(
      conEntrada(entradaLista(), {
        'POST /api/v1/entradas/1/confirmar': () => respuestaJson(resultadoConfirmacion()),
      }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Confirmar la entrada' }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByText(/Después ya no se podrá editar/)).toBeInTheDocument()
    // Hasta aquí no se ha llamado a confirmar: lo pide la persona, a sabiendas.
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/confirmar')).toHaveLength(0)

    await usuario.click(within(dialogo).getByRole('button', { name: 'Confirmar y registrar' }))

    expect(llamadasA(espia, 'POST /api/v1/entradas/1/confirmar')).toHaveLength(1)
    const resumen = await screen.findByText('Entrada registrada')
    expect(resumen).toBeInTheDocument()
    expect(within(principal()).getByText(/Las existencias ya están actualizadas/)).toBeInTheDocument()
    expect(within(principal()).getByText(/existencias 40 → 60/)).toBeInTheDocument()
    // Confirmada: la pantalla pasa a solo lectura (RN-09).
    expect(screen.queryByRole('button', { name: 'Confirmar la entrada' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('N.º de factura')).not.toBeInTheDocument()
  })

  it('dice qué se dio de alta al confirmar y enlaza con la factura (RF-29, RF-36)', async () => {
    simularApi(
      conEntrada(entradaLista(), {
        'POST /api/v1/entradas/1/confirmar': () =>
          respuestaJson(resultadoConfirmacion({ productos_creados: 1, proveedor_creado_id: 9 })),
      }),
    )
    const usuario = renderizar()
    await cargada()
    await usuario.click(screen.getByRole('button', { name: 'Confirmar la entrada' }))
    await usuario.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmar y registrar' }),
    )

    expect(
      await screen.findByText(/se registró un proveedor nuevo y un producto nuevo/),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver la factura' })).toHaveAttribute('href', '/facturas/1')
  })

  it('reintentar una confirmación ya hecha no vuelve a sumar nada (RN-07, CP-06)', async () => {
    simularApi(
      conEntrada(entradaLista(), {
        'POST /api/v1/entradas/1/confirmar': () =>
          respuestaJson(resultadoConfirmacion({ lineas: [], ya_estaba_confirmada: true })),
      }),
    )
    const usuario = renderizar()
    await cargada()
    await usuario.click(screen.getByRole('button', { name: 'Confirmar la entrada' }))
    await usuario.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmar y registrar' }),
    )

    expect(await screen.findByText('La entrada ya estaba confirmada')).toBeInTheDocument()
    expect(screen.getByText('No se volvió a sumar nada al inventario.')).toBeInTheDocument()
  })

  it('un rechazo del backend se explica sin cerrar el diálogo (AGENTS §6)', async () => {
    simularApi(
      conEntrada(entradaLista(), {
        'POST /api/v1/entradas/1/confirmar': () =>
          respuestaJson(
            { detail: 'La factura A-00123 de este proveedor ya está registrada.' },
            409,
          ),
      }),
    )
    const usuario = renderizar()
    await cargada()
    await usuario.click(screen.getByRole('button', { name: 'Confirmar la entrada' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Confirmar y registrar' }))

    expect(
      await within(dialogo).findByText('La factura A-00123 de este proveedor ya está registrada.'),
    ).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Confirmar y registrar' })).toBeInTheDocument()
  })

  it('cancelar avisa de que no toca el inventario y acepta un motivo (RF-34, CP-21)', async () => {
    const espia = simularApi(
      conEntrada(entradaLista(), {
        'POST /api/v1/entradas/1/cancelar': () =>
          respuestaJson(entradaLista({ estado: 'CANCELADA', motivo: 'La mercancía no llegó' })),
      }),
    )
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Cancelar la entrada' }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByText(/sin tocar el inventario ni los costos/)).toBeInTheDocument()
    await usuario.type(within(dialogo).getByLabelText('Motivo (opcional)'), 'La mercancía no llegó')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar la entrada' }))

    expect(llamadasA(espia, 'POST /api/v1/entradas/1/cancelar')[0].cuerpo).toEqual({
      motivo: 'La mercancía no llegó',
    })
    expect(await screen.findByText('Entrada cancelada')).toBeInTheDocument()
    expect(screen.queryByLabelText('N.º de factura')).not.toBeInTheDocument()
  })

  it('una entrada confirmada no ofrece corregir ni confirmar (RN-09)', async () => {
    simularApi(conEntrada(entradaLista({ estado: 'CONFIRMADA' })))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    expect(screen.queryByLabelText('N.º de factura')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirmar la entrada' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Añadir una línea' })).not.toBeInTheDocument()
    expect(within(principal()).getByText('La entrada se registró y actualizó las existencias.')).toBeInTheDocument()
  })
})

describe('Documento de una entrada cerrada', () => {
  it('no ofrece cargar la factura cuando ya no se puede editar (RN-09)', async () => {
    simularApi(conEntrada(entradaLista({ estado: 'CONFIRMADA', archivo: null })))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    expect(screen.queryByRole('button', { name: 'Cargar factura' })).not.toBeInTheDocument()
    expect(
      within(principal()).getByText(
        'Esta entrada se registró sin documento: sus datos se escribieron a mano.',
      ),
    ).toBeInTheDocument()
  })
})

/**
 * Una factura de almacén trae doce o cuarenta renglones. Lo que se comprueba aquí es que
 * la pantalla deja trabajarlos: dice cuántos van, cuántos faltan, y permite quedarse solo
 * con un grupo. Los contadores salen de los requisitos del backend, de modo que
 * «pendientes» es exactamente lo que impide confirmar (AGENTS §5).
 */
describe('Revisión de una factura con muchas líneas', () => {
  const entradaDeTresLineas = () =>
    entradaLista({
      lineas: [
        lineaLista({ id: 1, orden: 1, descripcion: 'Cemento gris 42.5 kg' }),
        lineaLista({ id: 2, orden: 2, descripcion: 'Arena lavada', factor_conversion: null }),
        lineaLista({ id: 3, orden: 3, descripcion: 'Bloque de 6', incluido: false }),
      ],
      requisitos: [
        { mensaje: 'Línea 2: confirma las unidades por medida: cuánto contiene cada sco de la factura en la medida base.', linea_id: 2 },
      ],
      puede_confirmarse: false,
    })

  it('cuenta las líneas listas, las pendientes y las excluidas', async () => {
    simularApi(conEntrada(entradaDeTresLineas()))
    renderizar()
    await cargada()

    const resumen = within(principal()).getByRole('group', { name: 'Estado de las líneas' })
    expect(within(resumen).getByText('3 líneas')).toBeInTheDocument()
    expect(within(resumen).getByText('1 pendiente')).toBeInTheDocument()
    expect(within(resumen).getByText('1 lista')).toBeInTheDocument()
    expect(within(resumen).getByText('1 excluida')).toBeInTheDocument()
  })

  it('filtrar por pendientes deja a la vista solo las que impiden confirmar', async () => {
    simularApi(conEntrada(entradaDeTresLineas()))
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: '1 pendiente' }))

    expect(within(principal()).getByText('Arena lavada')).toBeInTheDocument()
    expect(within(principal()).queryByText('Cemento gris 42.5 kg')).not.toBeInTheDocument()
    expect(within(principal()).queryByText('Bloque de 6')).not.toBeInTheDocument()

    // El filtro se quita volviéndolo a pulsar: no deja la pantalla a medias sin salida.
    await usuario.click(screen.getByRole('button', { name: '1 pendiente' }))
    expect(within(principal()).getByText('Cemento gris 42.5 kg')).toBeInTheDocument()
  })

  it('un grupo vacío no se ofrece como filtro', async () => {
    simularApi(conEntrada(entradaLista({ lineas: [lineaLista()] })))
    renderizar()
    await cargada()

    expect(screen.getByText('0 pendientes')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '0 pendientes' })).not.toBeInTheDocument()
  })

  it('el costo anterior y las existencias se despliegan por línea, no ocupan el renglón', async () => {
    simularApi(conEntrada(entradaLista()))
    const usuario = renderizar()
    await cargada()

    // En reposo el renglón enseña las cifras de la factura, no el resto.
    expect(within(principal()).queryByText('Costo anterior')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Ver los detalles de la línea 1' }))
    expect(within(principal()).getByText('Costo anterior')).toBeInTheDocument()
    expect(within(principal()).getByText('Existencias')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Ocultar los detalles de la línea 1' }))
    expect(within(principal()).queryByText('Costo anterior')).not.toBeInTheDocument()
  })

  it('sin factor escrito el renglón enseña el que se aplicaría, no un hueco', async () => {
    // RN-05: la factura viene en la medida base del producto, así que el factor es 1 y
    // nadie tiene que escribirlo. El backend lo dice en `factor_efectivo`.
    simularApi(
      conEntrada(
        entradaLista({
          lineas: [lineaLista({ factor_conversion: null, factor_efectivo: '1.000000' })],
        }),
      ),
    )
    renderizar()
    await cargada()

    const factor = screen.getByLabelText('Unidades por medida de la línea 1')
    expect(factor).toHaveValue('')
    expect(factor).toHaveAttribute('placeholder', '1')
  })

  it('el contador sube la cantidad de uno en uno y la guarda sin salir del campo', async () => {
    const espia = simularApi(conEntrada(entradaLista()))
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Sumar 1: Cantidad de la línea 1' }))

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toEqual({ cantidad: '21' })
  })

  it('el contador del factor parte del que se aplicaría y no baja de 1', async () => {
    // Con el campo vacío el renglón ya enseña el factor por omisión (1): «+» da 2, y «−»
    // no tiene a dónde bajar, porque un factor de 0 no convierte nada (RN-05).
    const espia = simularApi(
      conEntrada(
        entradaLista({
          lineas: [lineaLista({ factor_conversion: null, factor_efectivo: '1.000000' })],
        }),
      ),
    )
    const usuario = renderizar()
    await cargada()

    expect(
      screen.getByRole('button', { name: 'Restar 1: Unidades por medida de la línea 1' }),
    ).toBeDisabled()
    await usuario.click(
      screen.getByRole('button', { name: 'Sumar 1: Unidades por medida de la línea 1' }),
    )

    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')[0].cuerpo).toEqual({
      factor_conversion: '2',
    })
  })

  it('la cantidad no admite decimales: se cuenta en piezas', async () => {
    const espia = simularApi(conEntrada(entradaLista()))
    const usuario = renderizar()
    await cargada()

    const cantidad = screen.getByLabelText('Cantidad de la línea 1')
    await usuario.clear(cantidad)
    await usuario.type(cantidad, '20.5')
    await usuario.tab()

    expect(await screen.findByText('Escribe un número entero, por ejemplo 12.')).toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')).toHaveLength(0)
  })

  it('el factor no admite decimales: se cuenta en piezas', async () => {
    const espia = simularApi(conEntrada(entradaLista()))
    const usuario = renderizar()
    await cargada()

    const factor = screen.getByLabelText('Unidades por medida de la línea 1')
    await usuario.clear(factor)
    await usuario.type(factor, '1.5')
    await usuario.tab()

    expect(await screen.findByText('Escribe un número entero, por ejemplo 12.')).toBeInTheDocument()
    expect(llamadasA(espia, 'PATCH /api/v1/entradas/1/lineas/1')).toHaveLength(0)
  })

  it('sin producto el despliegue dice qué falta, no tres casillas vacías', async () => {
    simularApi(conEntrada(entradaDetalle()))
    const usuario = renderizar()
    await cargada()

    await usuario.click(screen.getByRole('button', { name: 'Ver los detalles de la línea 1' }))

    expect(within(principal()).getByText('Falta el producto')).toBeInTheDocument()
    expect(
      within(principal()).getByText(
        'Elígelo para ver el costo habitual y las existencias de esta línea.',
      ),
    ).toBeInTheDocument()
    expect(within(principal()).queryByText('Existencias')).not.toBeInTheDocument()
    expect(within(principal()).queryByText('Costo anterior')).not.toBeInTheDocument()
  })

  it('mantiene visible el descuento aunque no se haya indicado', async () => {
    simularApi(conEntrada(entradaLista({ lineas: [lineaLista({ descuento: null })] })))
    renderizar()
    await cargada()

    expect(screen.getByRole('columnheader', { name: 'Descuento ($)' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Importe' })).toBeInTheDocument()
    expect(screen.getByLabelText('Descuento de la línea 1')).toHaveAttribute('placeholder', 'Sin dato')
  })

  it('una línea sin descuento se clasifica como normal por omisión', async () => {
    // RN-16: la persona confirma la clasificación al confirmar la entrada; la pantalla no
    // la obliga a elegir de una lista vacía cuando no hay nada que decidir.
    simularApi(
      conEntrada(
        entradaLista({
          lineas: [lineaLista({ tipo_costo: null, tipo_costo_efectivo: 'NORMAL' })],
        }),
      ),
    )
    renderizar()
    await cargada()

    const selector = screen.getByLabelText('Clasificación de la línea 1')
    expect(selector).toHaveValue('NORMAL')
    expect(within(selector).getAllByRole('option', { name: 'Costo normal' })).toHaveLength(1)
    expect(within(selector).queryByRole('option', { name: 'Sin clasificar' })).not.toBeInTheDocument()
  })

  it('muestra el descuento y propone promoción por defecto', async () => {
    simularApi(
      conEntrada(
        entradaLista({
          lineas: [
            lineaLista({ descuento: '3.00', tipo_costo: null, tipo_costo_efectivo: 'PROMOCIONAL' }),
          ],
        }),
      ),
    )
    renderizar()
    await cargada()

    const selector = screen.getByLabelText('Clasificación de la línea 1')
    expect(selector).toHaveValue('PROMOCIONAL')
    expect(screen.getByLabelText('Descuento de la línea 1')).toHaveValue('3')
  })

  it('el pie suma los importes de los renglones', async () => {
    simularApi(conEntrada(entradaLista({ suma_lineas: '165.00' })))
    renderizar()
    await cargada()

    const pie = within(principal()).getByText('1 línea entra al inventario').closest('tr')
    expect(within(pie as HTMLElement).getByText('$165.00')).toBeInTheDocument()
  })
})
