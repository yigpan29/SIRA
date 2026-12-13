import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import {
  archivoFactura,
  coincidenciaProducto,
  coincidenciaProveedor,
  entradaBorrador,
  entradaDetalle,
  facturaExtraida,
  lineaEntrada,
  productoCandidato,
} from '../../test/datosEntradas'
import { proveedor } from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi, type TablaApi } from '../../test/simularApi'
import type { EntradaDetalle } from '../../types/entradas'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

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
  ...extra,
})

/**
 * Entrada ya confirmada: la pantalla queda en modo lectura (RN-09). Las pruebas de cómo
 * se presenta lo leído usan este estado; las de corrección usan el borrador.
 */
const registrada = (cambios: Partial<EntradaDetalle> = {}): EntradaDetalle =>
  entradaDetalle({ estado: 'CONFIRMADA', fecha_confirmacion: '2026-12-09T16:00:00Z', ...cambios })

const principal = () => screen.getByRole('main')
const filaDe = (concepto: string) => screen.getByText(concepto).closest('tr')!
/** El valor que acompaña a un rótulo de la ficha ("Total" → "$181.90"). */
const valorDe = (rotulo: string) =>
  within(principal()).getByText(rotulo).parentElement!.querySelector('dd')!.textContent

describe('Revisión de una factura leída', () => {
  it('omite el aviso duplicado de datos generales sin ocultar los productos', async () => {
    simularApi(conEntrada(entradaDetalle({ avisos: [{ tipo: 'DATOS_INCOMPLETOS', mensaje: 'No se pudo leer el proveedor. Complétalo antes de confirmar la entrada.', entrada_id: null, factura_id: null }] })))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })
    expect(screen.queryByText('Faltan datos por completar')).not.toBeInTheDocument()
    expect(screen.queryByText(/No se pudo leer el proveedor/)).not.toBeInTheDocument()
    expect(screen.getByText('Cemento gris 42.5 kg')).toBeInTheDocument()
  })

  beforeEach(() => {
    document.title = ''
  })

  it('muestra el documento original junto a los datos leídos (RF-27)', async () => {
    simularApi(conEntrada(entradaDetalle()))
    renderizar()

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })).toBeInTheDocument()
    // El PDF se incrusta pidiéndolo al backend, que lo sirve solo con sesión (RNF-04).
    const incrustado = principal().querySelector('object')!
    expect(incrustado).toHaveAttribute(
      'data',
      '/api/v1/entradas/1/archivo#navpanes=0&view=FitH',
    )
    expect(incrustado).toHaveAttribute('type', 'application/pdf')
    expect(within(principal()).getByText('factura-a-00123.pdf')).toBeInTheDocument()
    expect(within(principal()).getByText('PDF · 180 kB')).toBeInTheDocument()
    expect(within(principal()).getByRole('link', { name: 'Descargar' })).toHaveAttribute(
      'href',
      '/api/v1/entradas/1/archivo?descargar=1',
    )
  })

  it('una imagen se muestra como imagen, con texto alternativo', async () => {
    simularApi(
      conEntrada(
        entradaDetalle({
          archivo: archivoFactura({ nombre_original: 'factura.png', tipo_mime: 'image/png' }),
        }),
      ),
    )
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    const imagen = within(principal()).getByRole('img', { name: 'Factura cargada: factura.png' })
    expect(imagen).toHaveAttribute('src', '/api/v1/entradas/1/archivo')
  })

  it('presenta la cabecera de la factura y los totales leídos (RF-20)', async () => {
    simularApi(conEntrada(registrada()))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    // El proveedor que dice la factura se muestra aunque no esté en el catálogo (RF-20).
    expect(valorDe('Proveedor')).toContain('Materiales del Istmo, S.A.')
    expect(valorDe('Proveedor')).toContain('RUC 8-NT-2-2024')
    expect(valorDe('N.º de factura')).toBe('A-00123')
    expect(valorDe('Fecha')).toBe('5 de diciembre de 2026')
    expect(valorDe('Subtotal')).toBe('$170.00')
    expect(valorDe('Impuesto')).toBe('$11.90')
    expect(valorDe('Total')).toBe('$181.90')
    // La suma de las líneas se concilia con el SUBTOTAL, no con el total: el total lleva
    // el impuesto, que no está en las líneas. Aquí cuadran, y se ve sin hacer cuentas.
    expect(valorDe('Suma de las líneas')).toBe('$170.00')
    expect(valorDe('Subtotal menos líneas')).toBe('$0.00')
    expect(within(principal()).getByText(/Leída el .* con gpt-5.4-mini/)).toBeInTheDocument()
  })

  it('sin nombre de proveedor legible el campo lo dice, aunque lleve insignia', async () => {
    // Antes el campo quedaba en blanco con solo la insignia: un hueco sin explicación.
    simularApi(
      conEntrada(
        registrada({
          proveedor_sugerido: coincidenciaProveedor({ nombre_leido: null, ruc_leido: null }),
        }),
      ),
    )
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    expect(valorDe('Proveedor')).toContain('No legible')
    expect(valorDe('Proveedor')).toContain('Nuevo')
  })

  it('un dato que la factura no dejó leer se escribe "No legible", nunca como cero', async () => {
    simularApi(
      conEntrada(
        registrada({
          factura: facturaExtraida({ numero_original: null, fecha: null, impuesto: null, total: null }),
          suma_lineas: null,
        }),
      ),
    )
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    // Cuatro campos sin leer: ninguno aparece como 0.00 (PRD §8.1).
    expect(within(principal()).getAllByText('No legible').length).toBeGreaterThanOrEqual(4)
    expect(within(principal()).queryByText('$0.00')).not.toBeInTheDocument()
  })

  it('cada línea dice si el producto ya está en el catálogo, es nuevo o hay que decidir (RF-23)', async () => {
    simularApi(
      conEntrada(
        registrada({
          lineas: [
            lineaEntrada({
              id: 1,
              orden: 1,
              descripcion: 'Cemento gris 42.5 kg',
              coincidencia: coincidenciaProducto({
                tipo: 'EXACTA',
                motivo: 'código del proveedor',
                producto: productoCandidato(),
              }),
            }),
            lineaEntrada({
              id: 2,
              orden: 2,
              descripcion: 'Arena fina m3',
              coincidencia: coincidenciaProducto({
                tipo: 'AMBIGUA',
                motivo: 'varios productos con un nombre parecido',
                candidatos: [productoCandidato({ id: 5, codigo_interno: 'ARE-001' })],
              }),
            }),
            lineaEntrada({ id: 3, orden: 3, descripcion: 'Clavos 2"', coincidencia: coincidenciaProducto() }),
          ],
        }),
      ),
    )
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    expect(within(filaDe('Cemento gris 42.5 kg')).getByText(/Ya registrado/)).toBeInTheDocument()
    expect(within(filaDe('Cemento gris 42.5 kg')).getByRole('link', { name: /CEM-001/ })).toHaveAttribute(
      'href',
      '/productos/3',
    )
    expect(within(filaDe('Arena fina m3')).getByText('Por revisar')).toBeInTheDocument()
    expect(within(filaDe('Arena fina m3')).getByText(/1 producto parecido/)).toBeInTheDocument()
    expect(within(filaDe('Clavos 2"')).getByText('Nuevo')).toBeInTheDocument()
    expect(within(filaDe('Clavos 2"')).getByText(/No está en el catálogo/)).toBeInTheDocument()
  })

  it('lo que no se pudo leer de una línea se dice en su renglón (RF-24)', async () => {
    simularApi(
      conEntrada(
        registrada({
          lineas: [
            lineaEntrada({
              descripcion: 'Bloque 15 cm',
              cantidad: null,
              costo_unitario: null,
              observaciones: ['Cantidad ilegible', 'Costo unitario ilegible'],
            }),
          ],
        }),
      ),
    )
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    const fila = within(filaDe('Bloque 15 cm'))
    expect(fila.getByText('Cantidad ilegible')).toBeInTheDocument()
    expect(fila.getByText('Costo unitario ilegible')).toBeInTheDocument()
    expect(fila.getAllByText('No legible')).toHaveLength(2)
  })

  it('indica la promoción solo en la clasificación, sin etiqueta junto al producto', async () => {
    simularApi(conEntrada(entradaDetalle({ lineas: [lineaEntrada({ promocion_sugerida: true, tipo_costo: 'PROMOCIONAL', tipo_costo_efectivo: 'PROMOCIONAL' })] })))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    expect(screen.getByRole('combobox', { name: 'Clasificación de la línea 1' })).toHaveValue('PROMOCIONAL')
    expect(within(principal()).getAllByText('Promoción').every((elemento) => elemento.tagName === 'OPTION')).toBe(true)
  })

  it('el proveedor leído se presenta como sugerencia, no como asignado (RN-01)', async () => {
    simularApi(
      conEntrada(
        registrada({
          proveedor_sugerido: coincidenciaProveedor({
            tipo: 'AMBIGUA',
            motivo: 'nombre parecido',
            candidatos: [
              proveedor({ id: 3, nombre_comercial: 'Materiales del Istmo Norte' }),
              proveedor({ id: 4, nombre_comercial: 'Materiales del Istmo Sur' }),
            ],
          }),
          factura: facturaExtraida({ proveedor: null }),
        }),
      ),
    )
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    // Se nombra lo que la factura dice y los candidatos, sin elegir por nadie (RN-01).
    expect(valorDe('Proveedor')).toContain('Materiales del Istmo, S.A.')
    expect(valorDe('Proveedor')).toContain('Por revisar')
    expect(
      within(principal()).getByText(
        'Hay 2 proveedores que coinciden por nombre parecido: Materiales del Istmo Norte, Materiales del Istmo Sur.',
      ),
    ).toBeInTheDocument()
    // El selector de proveedor sigue sin elegir: nadie ha asignado nada (RN-01).
    expect(within(principal()).queryByRole('combobox', { name: /Proveedor de esta entrada/ })).toBeNull()
  })

  it('una anotación de la lectura se quita con la «x»; los demás avisos no la tienen', async () => {
    const aviso = (tipo: 'LECTURA' | 'TOTALES_NO_CUADRAN', mensaje: string) => ({
      tipo,
      mensaje,
      entrada_id: null,
      factura_id: null,
    })
    const totales = aviso('TOTALES_NO_CUADRAN', 'La suma no coincide.')
    const espia = simularApi(
      conEntrada(entradaDetalle({ avisos: [totales, aviso('LECTURA', 'El sello tapa la fecha.')] }), {
        'POST /api/v1/entradas/1/anotaciones/descartar': () => respuestaJson(entradaDetalle({ avisos: [totales] })),
      }),
    )
    const usuario = renderizar()
    await screen.findByText('El sello tapa la fecha.')
    expect(screen.getAllByRole('button', { name: 'Quitar la anotación' })).toHaveLength(1)

    await usuario.click(screen.getByRole('button', { name: 'Quitar la anotación' }))

    expect(llamadasA(espia, 'POST /api/v1/entradas/1/anotaciones/descartar')).toHaveLength(1)
    expect(screen.queryByText('El sello tapa la fecha.')).not.toBeInTheDocument()
    expect(screen.getByText('La suma no coincide.')).toBeInTheDocument()
  })

  it('los avisos del backend se muestran arriba, con enlace al duplicado (RF-25)', async () => {
    simularApi(
      conEntrada(
        entradaDetalle({
          avisos: [
            {
              tipo: 'DUPLICADO_REGISTRADO',
              mensaje: 'La factura A-00123 de este proveedor ya está registrada.',
              entrada_id: 9,
              factura_id: 4,
            },
            {
              tipo: 'TOTALES_NO_CUADRAN',
              mensaje: 'El total impreso no coincide con la suma de las líneas.',
              entrada_id: null,
              factura_id: null,
            },
          ],
        }),
      ),
    )
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    expect(screen.getByText('Esta factura ya está registrada')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver esa entrada' })).toHaveAttribute('href', '/entradas/9')
    expect(screen.getByText('Los totales no cuadran')).toBeInTheDocument()
  })

  it('un borrador no muestra datos inventados: ofrece leerlo con IA (RNF-13)', async () => {
    const espia = simularApi(conEntrada(entradaBorrador()))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 1' })

    expect(within(principal()).getByText(/El documento está guardado tal como llegó/)).toBeInTheDocument()
    expect(within(principal()).queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leer con IA' })).toBeInTheDocument()
    // No se ha llamado a procesar: la lectura la pide la persona.
    expect(llamadasA(espia, 'POST /api/v1/entradas/1/procesar')).toHaveLength(0)
  })

  it('"Leer con IA" pide el procesamiento y muestra lo leído', async () => {
    let leida = false
    const espia = simularApi({
      'GET /api/v1/entradas/1': () => respuestaJson(leida ? entradaDetalle() : entradaBorrador()),
      'POST /api/v1/entradas/1/procesar': () => {
        leida = true
        return respuestaJson(entradaDetalle())
      },
    })
    const usuario = renderizar()
    await screen.findByRole('button', { name: 'Leer con IA' })

    await usuario.click(screen.getByRole('button', { name: 'Leer con IA' }))

    // La línea leída aparece como renglón de la tabla, no como ficha con su título.
    expect(await within(principal()).findByText('Cemento gris 42.5 kg')).toBeInTheDocument()
    expect(within(principal()).getByLabelText('N.º de factura')).toHaveValue('A-00123')
    // Primera lectura: sin forzar.
    expect(Object.fromEntries(llamadasA(espia, 'POST /api/v1/entradas/1/procesar')[0].consulta).forzar).toBe('false')
    // Una vez leída, se ofrece volver a leerla, no leerla de nuevo a ciegas.
    expect(await screen.findByRole('button', { name: 'Volver a leer con IA' })).toBeInTheDocument()
  })

  it('volver a leer una factura ya leída se pide con `forzar` (RNF-13)', async () => {
    const espia = simularApi(
      conEntrada(entradaDetalle(), { 'POST /api/v1/entradas/1/procesar': () => respuestaJson(entradaDetalle()) }),
    )
    const usuario = renderizar()
    const boton = await screen.findByRole('button', { name: 'Volver a leer con IA' })

    await usuario.click(boton)

    expect(Object.fromEntries(llamadasA(espia, 'POST /api/v1/entradas/1/procesar')[0].consulta).forzar).toBe('true')
  })

  it('una entrada confirmada no ofrece volver a leerla ni cambiar su documento (RN-09)', async () => {
    // El backend responde 409 a las dos cosas: ofrecerlas sería ofrecer un error.
    simularApi(conEntrada(registrada()))
    renderizar()
    await screen.findByText('Entrada n.º 1')

    expect(screen.queryByRole('button', { name: /leer con IA/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sustituir documento' })).not.toBeInTheDocument()
  })

  it('un fallo del servicio de lectura se explica y se puede reintentar (RF-26)', async () => {
    simularApi(
      conEntrada(entradaBorrador(), {
        'POST /api/v1/entradas/1/procesar': () =>
          respuestaJson({ detail: 'El servicio de lectura no respondió a tiempo. Inténtalo de nuevo.' }, 504),
      }),
    )
    const usuario = renderizar()
    await usuario.click(await screen.findByRole('button', { name: 'Leer con IA' }))

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('El servicio de lectura no respondió a tiempo.')
    expect(within(alerta).getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('una entrada que no existe lo dice y ofrece volver al listado', async () => {
    simularApi({ 'GET /api/v1/entradas/1': () => respuestaJson({ detail: 'No encontrado.' }, 404) })
    renderizar()

    expect(await screen.findByText('Esta entrada no existe')).toBeInTheDocument()
    expect(within(principal()).getByRole('link', { name: 'Ir a las entradas' })).toHaveAttribute('href', '/entradas')
  })
})
