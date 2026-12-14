import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import { entradaBorrador, entradaResumen } from '../../test/datosEntradas'
import { pagina, proveedor } from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi, type TablaApi } from '../../test/simularApi'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

function renderizarEn(ruta: string) {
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

const conEntradas = (elementos: ReturnType<typeof entradaResumen>[], extra: TablaApi = {}): TablaApi => ({
  'GET /api/v1/entradas': () => respuestaJson(pagina(elementos)),
  ...extra,
})

/** Un File de verdad, con el tipo y el tamaño que la prueba necesita. */
function archivo(nombre = 'factura.pdf', tipo = 'application/pdf', bytes = 2048): File {
  const resultado = new File(['%PDF-1.7 contenido de prueba'], nombre, { type: tipo })
  Object.defineProperty(resultado, 'size', { value: bytes })
  return resultado
}

const campoArchivo = () => screen.getByLabelText('Factura en PDF, JPEG o PNG') as HTMLInputElement
const ultimaConsulta = (espia: ReturnType<typeof simularApi>) =>
  Object.fromEntries(llamadasA(espia, 'GET /api/v1/entradas').at(-1)!.consulta)

describe('Entradas: listado y carga de la factura', () => {
  beforeEach(() => {
    document.title = ''
  })

  it('arranca en "Por revisar" y consulta solo las entradas pendientes', async () => {
    const espia = simularApi(conEntradas([entradaResumen()]))
    renderizarEn('/entradas')

    expect(await screen.findByRole('cell', { name: /A-00123/ })).toBeInTheDocument()
    expect(ultimaConsulta(espia).estado).toBe('PENDIENTE_REVISION')
    const pestanas = screen.getByRole('group', { name: 'Estado de las entradas' })
    expect(within(pestanas).getByRole('button', { name: 'Por revisar' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('muestra el estado de cada entrada con texto, no solo con color', async () => {
    simularApi(
      conEntradas([
        entradaResumen({ id: 1, estado: 'PENDIENTE_REVISION' }),
        entradaResumen({ id: 2, estado: 'BORRADOR', numero_factura: null, total: null, total_lineas: 0 }),
      ]),
    )
    renderizarEn('/entradas')
    const tabla = await screen.findByRole('table')
    await within(tabla).findByRole('cell', { name: /A-00123/ })

    // El estado va con palabras en la fila, no solo con el color de la insignia.
    expect(within(tabla).getByText('Por revisar')).toBeInTheDocument()
    expect(within(tabla).getByText('Sin procesar')).toBeInTheDocument()
    // Sin número leído no se inventa ninguno, y el total ausente no se escribe como 0.
    expect(within(tabla).getByText('Sin número')).toBeInTheDocument()
    expect(within(tabla).getByText('No legible')).toBeInTheDocument()
  })

  it('un fallo de lectura se ve en el listado (RF-26)', async () => {
    simularApi(
      conEntradas([
        entradaResumen({ estado: 'BORRADOR', extraccion_error: 'El servicio de lectura no respondió a tiempo.' }),
      ]),
    )
    renderizarEn('/entradas')

    expect(await screen.findByText('El servicio de lectura no respondió a tiempo.')).toBeInTheDocument()
  })

  it('la pestaña "Sin procesar" cambia la consulta y la URL', async () => {
    const espia = simularApi(conEntradas([entradaResumen()]))
    const usuario = renderizarEn('/entradas')
    await screen.findByRole('cell', { name: /A-00123/ })

    await usuario.click(screen.getByRole('button', { name: 'Sin procesar' }))

    await waitFor(() => expect(ultimaConsulta(espia).estado).toBe('BORRADOR'))
  })

  it('permite consultar las canceladas desde su pestaña y desde la URL', async () => {
    const cancelada = entradaResumen({ id: 13, estado: 'CANCELADA', origen: 'MANUAL', numero_factura: null, nombre_archivo: null })
    const espia = simularApi(conEntradas([cancelada]))
    const usuario = renderizarEn('/entradas?estado=canceladas')

    expect(await screen.findByRole('link', { name: 'Abrir la entrada n.º 13' })).toBeInTheDocument()
    expect(ultimaConsulta(espia).estado).toBe('CANCELADA')
    expect(screen.getByRole('button', { name: 'Canceladas' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Cancelar la entrada n.º 13' })).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Por revisar' }))
    await waitFor(() => expect(ultimaConsulta(espia).estado).toBe('PENDIENTE_REVISION'))
    await usuario.click(screen.getByRole('button', { name: 'Canceladas' }))
    await waitFor(() => expect(ultimaConsulta(espia).estado).toBe('CANCELADA'))
  })

  it('muestra un estado vacío para las canceladas', async () => {
    simularApi(conEntradas([]))
    renderizarEn('/entradas?estado=canceladas')
    expect(await screen.findByText('No hay entradas canceladas')).toBeInTheDocument()
  })

  it('cargar una factura la envía como multiparte y abre su revisión', async () => {
    const espia = simularApi(
      conEntradas([], {
        'POST /api/v1/entradas': () => respuestaJson(entradaBorrador({ id: 7 }), 201),
        'GET /api/v1/entradas/7': () => respuestaJson(entradaBorrador({ id: 7 })),
      }),
    )
    const usuario = renderizarEn('/entradas')
    await screen.findByRole('table')

    await usuario.upload(campoArchivo(), archivo())

    // Se abre la pantalla de revisión de la entrada creada.
    expect(await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 7' })).toBeInTheDocument()
    const llamada = llamadasA(espia, 'POST /api/v1/entradas').at(-1)!
    const cuerpo = llamada.opciones?.body
    expect(cuerpo).toBeInstanceOf(FormData)
    const enviado = (cuerpo as FormData).get('archivo') as File
    expect(enviado.name).toBe('factura.pdf')
    // Con multiparte no se fija Content-Type: lo pone el navegador con su `boundary`.
    expect(new Headers(llamada.opciones?.headers).get('content-type')).toBeNull()
  })

  it('el campo solo ofrece los formatos admitidos, y un archivo grande no se envía', async () => {
    const espia = simularApi(conEntradas([]))
    const usuario = renderizarEn('/entradas')
    await screen.findByRole('table')

    // El propio campo filtra lo que el navegador deja elegir (RF-19).
    expect(campoArchivo().accept).toContain('application/pdf')
    expect(campoArchivo().accept).toContain('image/png')
    expect(campoArchivo().accept).not.toContain('application/vnd')

    // Lo que sí llega al campo y no cumple se rechaza aquí, sin gastar una petición.
    await usuario.upload(campoArchivo(), archivo('escaneo.png', 'image/png', 21 * 1024 * 1024))

    expect(await screen.findByRole('alert')).toHaveTextContent('el límite es 20 MB')
    expect(llamadasA(espia, 'POST /api/v1/entradas')).toHaveLength(0)
  })

  it('un error del backend al cargar se muestra tal como lo explica (RF-19)', async () => {
    simularApi(
      conEntradas([], {
        'POST /api/v1/entradas': () =>
          respuestaJson({ detail: 'El archivo no es un PDF, JPEG o PNG válido.' }, 422),
      }),
    )
    const usuario = renderizarEn('/entradas')
    await screen.findByRole('table')

    await usuario.upload(campoArchivo(), archivo())

    expect(await screen.findByRole('alert')).toHaveTextContent('El archivo no es un PDF, JPEG o PNG válido.')
  })

  const repetido = 'Este mismo archivo ya está en la entrada n.º 9 (ya confirmada).'
  const conArchivoRepetido = () =>
    conEntradas([], {
      'POST /api/v1/entradas': (_opciones, consulta) =>
        consulta.get('permitir_repetido') === 'true'
          ? respuestaJson(entradaBorrador({ id: 12 }), 201)
          : respuestaJson({ detail: repetido, errores: [{ campo: 'archivo', mensaje: repetido }] }, 409),
      'GET /api/v1/entradas/12': () => respuestaJson(entradaBorrador({ id: 12 })),
    })

  it('un archivo repetido pregunta antes de cargarlo, y si se acepta lo carga (RF-25)', async () => {
    const espia = simularApi(conArchivoRepetido())
    const usuario = renderizarEn('/entradas')
    await screen.findByRole('table')

    await usuario.upload(campoArchivo(), archivo())
    const dialogo = await screen.findByRole('dialog', { name: 'Este archivo ya se cargó antes' })
    expect(dialogo).toHaveTextContent('entrada n.º 9')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cargar de todos modos' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 12' })).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/entradas')).toHaveLength(2)
  })

  it('si no quiere cargar el repetido, no se vuelve a enviar nada', async () => {
    const espia = simularApi(conArchivoRepetido())
    const usuario = renderizarEn('/entradas')
    await screen.findByRole('table')

    await usuario.upload(campoArchivo(), archivo())
    const dialogo = await screen.findByRole('dialog', { name: 'Este archivo ya se cargó antes' })
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/entradas')).toHaveLength(1)
  })

  it('el historial consulta solo las confirmadas', async () => {
    const espia = simularApi(conEntradas([entradaResumen({ estado: 'CONFIRMADA' })]))
    const usuario = renderizarEn('/entradas')
    await screen.findByRole('cell', { name: /A-00123/ })

    await usuario.click(screen.getByRole('button', { name: 'Historial' }))

    await waitFor(() => expect(ultimaConsulta(espia).estado).toBe('CONFIRMADA'))
    expect(screen.queryByRole('button', { name: /Cancelar la entrada/ })).not.toBeInTheDocument()
  })

  it('una carga hecha por error se cancela desde el listado (RF-34)', async () => {
    const espia = simularApi(
      conEntradas([entradaResumen({ id: 12, estado: 'BORRADOR' })], {
        'POST /api/v1/entradas/12/cancelar': () => respuestaJson(entradaBorrador({ id: 12 })),
      }),
    )
    const usuario = renderizarEn('/entradas?estado=sin_procesar')

    await usuario.click(await screen.findByRole('button', { name: 'Cancelar la entrada n.º 12' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Cancelar la entrada' })
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar la entrada' }))

    await waitFor(() => expect(llamadasA(espia, 'POST /api/v1/entradas/12/cancelar')).toHaveLength(1))
  })

  it('sin entradas invita a cargar una factura, sin inventar registros', async () => {
    simularApi(conEntradas([]))
    renderizarEn('/entradas')

    expect(await screen.findByText('No hay nada por revisar')).toBeInTheDocument()
    // Sin datos simulados: el estado vacío no trae entradas de ejemplo (AGENTS §1.3).
    expect(screen.queryByRole('link', { name: /Abrir la entrada/ })).not.toBeInTheDocument()
    expect(document.title).toBe('Entradas de inventario | SIRA')
  })

  it('"Abrir" lleva a la revisión conservando la vista del listado', async () => {
    simularApi(
      conEntradas([entradaResumen({ id: 4, proveedor: proveedor() })], {
        'GET /api/v1/entradas/4': () => respuestaJson(entradaBorrador({ id: 4 })),
      }),
    )
    const usuario = renderizarEn('/entradas?estado=historial')
    const abrir = await screen.findByRole('link', { name: 'Abrir la entrada n.º 4' })

    await usuario.click(abrir)

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrada n.º 4' })).toBeInTheDocument()
    // El enlace de vuelta de la página (no el del menú lateral) conserva la vista.
    const principal = screen.getByRole('main')
    expect(within(principal).getByRole('link', { name: 'Entradas de inventario' })).toHaveAttribute(
      'href',
      '/entradas?estado=historial',
    )
  })
})
