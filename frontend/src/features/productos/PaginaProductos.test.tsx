import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import {
  CATEGORIA_CEMENTOS,
  CATEGORIA_PINTURAS,
  pagina,
  productoDetalle,
  productoResumen,
  proveedor,
  resultadoMovimiento,
  UNIDAD_SACO,
  UNIDAD_UNIDAD,
} from '../../test/datosInventario'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, PAGINA_VACIA, simularApi, type TablaApi } from '../../test/simularApi'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

/** Catálogos de los filtros y del formulario (GET /categorias, /unidades y /proveedores). */
const CATALOGOS: TablaApi = {
  'GET /api/v1/categorias': () => respuestaJson([CATEGORIA_CEMENTOS, CATEGORIA_PINTURAS]),
  'GET /api/v1/unidades': () => respuestaJson([UNIDAD_UNIDAD, UNIDAD_SACO]),
  'GET /api/v1/proveedores': () =>
    respuestaJson(pagina([proveedor(), proveedor({ id: 8, nombre_comercial: 'Pinturas del Istmo' })])),
}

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

const barraFiltros = () => screen.getByRole('search', { name: 'Buscar y filtrar productos' })
const pestanas = () => screen.getByRole('group', { name: 'Estado de los productos' })
const filaDe = (nombre: string) => screen.getByRole('link', { name: nombre }).closest('tr')!
const ultimaConsulta = (espia: ReturnType<typeof simularApi>) =>
  Object.fromEntries(llamadasA(espia, 'GET /api/v1/productos').at(-1)!.consulta)
/** El total de la franja superior: "2 productos". */
const total = (texto: string) => screen.findByText((_, elemento) => elemento?.tagName === 'P' && elemento.textContent === texto)

/** Espera a que los selectores de filtros tengan las opciones de los catálogos. */
async function esperarCatalogos() {
  await within(barraFiltros()).findByRole('option', { name: 'Pinturas del Istmo' })
}

describe('Página de productos: listado', () => {
  beforeEach(() => {
    document.title = ''
  })

  it('muestra las filas de la API con el estado tal como lo calcula el backend (RN-25)', async () => {
    simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': () =>
        respuestaJson(
          pagina([
            // Existencias (50) por encima del punto de reorden (10), pero el backend dice AGOTADO:
            // el frontend no recalcula el umbral, muestra lo que recibe.
            productoResumen({ id: 1, nombre: 'Cemento gris', existencias: '50.0000', estado_existencias: 'AGOTADO' }),
            productoResumen({
              id: 2,
              codigo_interno: 'PIN-010',
              nombre: 'Pintura blanca',
              categoria: null,
              unidad_base: UNIDAD_UNIDAD,
              existencias: '1250.5000',
              punto_reorden: '0.0000',
              estado_existencias: 'REABASTECER',
            }),
          ]),
        ),
    })
    renderizarEn('/productos')

    expect(await screen.findByRole('link', { name: 'Cemento gris' })).toHaveAttribute('href', '/productos/1')
    expect(screen.getByRole('table', { name: 'Productos' })).toBeInTheDocument()
    expect(await total('2 productos')).toBeInTheDocument()

    const cemento = filaDe('Cemento gris')
    expect(within(cemento).getByText('CEM-001')).toBeInTheDocument()
    expect(within(cemento).getByText('Cementos')).toBeInTheDocument()
    expect(within(cemento).getByText('50 sco')).toBeInTheDocument()
    expect(within(cemento).getByText('10 sco')).toBeInTheDocument()
    expect(within(cemento).getByText('Agotado')).toBeInTheDocument()
    expect(within(cemento).queryByText('Disponible')).not.toBeInTheDocument()

    const pintura = filaDe('Pintura blanca')
    expect(within(pintura).getByText('Sin categoría')).toBeInTheDocument()
    expect(within(pintura).getByText('1,250.5 und')).toBeInTheDocument()
    expect(within(pintura).getByText('Por reabastecer')).toBeInTheDocument()
    expect(document.title).toBe('Productos | SIRA')
  })

  it('por defecto pide los productos activos de la página 1, ordenados por nombre', async () => {
    const espia = simularApi(CATALOGOS)
    renderizarEn('/productos')
    await screen.findByText('No hay productos activos')
    const [primera] = llamadasA(espia, 'GET /api/v1/productos')
    expect(Object.fromEntries(primera.consulta)).toEqual({ activo: 'true', pagina: '1', por_pagina: '20' })
    expect(within(pestanas()).getByRole('button', { name: 'Activos' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('columnheader', { name: /Producto/ })).toHaveAttribute('aria-sort', 'ascending')
  })

  it('la búsqueda se aplica sola al dejar de escribir y los filtros al elegirlos, sin botón "Aplicar"', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos')
    await screen.findByText('No hay productos activos')
    await esperarCatalogos()
    expect(within(barraFiltros()).queryByRole('button', { name: 'Aplicar filtros' })).not.toBeInTheDocument()

    const barra = barraFiltros()
    await usuario.type(within(barra).getByLabelText('Buscar'), 'cemento')
    await waitFor(() => expect(ultimaConsulta(espia).busqueda).toBe('cemento'))
    // Una sola consulta con el texto completo: no una por tecla.
    const busquedas = llamadasA(espia, 'GET /api/v1/productos').map((l) => l.consulta.get('busqueda'))
    expect(busquedas.filter(Boolean)).toEqual(['cemento'])

    await usuario.selectOptions(within(barra).getByLabelText('Categoría'), 'Cementos')
    await usuario.selectOptions(within(barra).getByLabelText('Proveedor'), 'Pinturas del Istmo')
    await usuario.click(within(pestanas()).getByRole('button', { name: 'Agotados' }))

    await waitFor(() =>
      expect(ultimaConsulta(espia)).toEqual({
        busqueda: 'cemento',
        categoria_id: '1',
        proveedor_id: '8',
        estado_existencias: 'AGOTADO',
        pagina: '1',
        por_pagina: '20',
      }),
    )
    expect(await screen.findByText('Ningún producto coincide')).toBeInTheDocument()
    // Los filtros aplicados se ven en la franja de la tabla, cada uno con su ✕.
    const aplicados = screen.getByRole('list', { name: 'Filtros aplicados' })
    expect(within(aplicados).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Búsqueda:cemento',
      'Categoría:Cementos',
      'Proveedor:Pinturas del Istmo',
    ])
  })

  it('Enter busca en el acto y la ✕ borra la búsqueda', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos')
    await screen.findByText('No hay productos activos')
    const buscar = within(barraFiltros()).getByLabelText('Buscar')
    await usuario.type(buscar, 'saco{Enter}')
    expect(ultimaConsulta(espia).busqueda).toBe('saco')

    await usuario.click(within(barraFiltros()).getByRole('button', { name: 'Borrar búsqueda' }))
    expect(buscar).toHaveValue('')
    expect(buscar).toHaveFocus()
    await waitFor(() => expect(ultimaConsulta(espia).busqueda).toBeUndefined())
  })

  it.each([
    ['Agotados', { estado_existencias: 'AGOTADO' }],
    ['Por reabastecer', { estado_existencias: 'REABASTECER' }],
    ['Disponibles', { estado_existencias: 'DISPONIBLE' }],
    ['Inactivos', { activo: 'false' }],
    ['Todos', {}],
  ])('la pestaña %s pide ese estado y queda marcada', async (pestana, esperado) => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos')
    await screen.findByText('No hay productos activos')
    await usuario.click(within(pestanas()).getByRole('button', { name: pestana }))
    await waitFor(() => expect(ultimaConsulta(espia)).toEqual({ ...esperado, pagina: '1', por_pagina: '20' }))
    expect(within(pestanas()).getByRole('button', { name: pestana })).toHaveAttribute('aria-pressed', 'true')
    expect(within(pestanas()).getByRole('button', { name: 'Activos' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('una vista sin resultados dice qué significa, en lugar de culpar a los filtros', async () => {
    simularApi(CATALOGOS)
    renderizarEn('/productos?existencias=AGOTADO')
    expect(await screen.findByText('Ningún producto agotado')).toBeInTheDocument()
    expect(screen.getByText('Todos los productos activos tienen existencias.')).toBeInTheDocument()
  })

  it('un filtro en la URL inicial se envía al backend (CP-17)', async () => {
    const espia = simularApi(CATALOGOS)
    renderizarEn('/productos?proveedor=7&estado=todos')
    await screen.findByText('Ningún producto coincide')
    const llamadas = llamadasA(espia, 'GET /api/v1/productos')
    expect(llamadas).toHaveLength(1)
    // "todos": sin el parámetro activo.
    expect(Object.fromEntries(llamadas[0].consulta)).toEqual({ proveedor_id: '7', pagina: '1', por_pagina: '20' })

    await esperarCatalogos()
    expect(within(barraFiltros()).getByLabelText('Proveedor')).toHaveValue('7')
    expect(within(pestanas()).getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Quitar filtro Proveedor: Ferretería El Clavo' })).toBeInTheDocument()
  })

  it('sin filtros y sin productos, invita a registrar el primero', async () => {
    simularApi(CATALOGOS)
    renderizarEn('/productos')
    expect(await screen.findByText('No hay productos activos')).toBeInTheDocument()
    expect(screen.queryByText('Ningún producto coincide')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Registrar producto' })).toHaveLength(2)
  })

  it('con filtros y sin resultados, ofrece limpiarlos y vuelve a consultar sin ellos', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos?busqueda=inexistente&estado=todos')
    expect(await screen.findByText('Ningún producto coincide')).toBeInTheDocument()
    expect(screen.queryByText('No hay productos activos')).not.toBeInTheDocument()

    // Hay dos: el de la franja de filtros y el del estado vacío.
    await usuario.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0])
    await screen.findByText('No hay productos activos')
    expect(ultimaConsulta(espia)).toEqual({ activo: 'true', pagina: '1', por_pagina: '20' })
    expect(within(barraFiltros()).getByLabelText('Buscar')).toHaveValue('')
  })

  it('quitar un filtro con su ✕ conserva los demás', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos?busqueda=gris&categoria=1&pagina=3')
    await screen.findByRole('search', { name: 'Buscar y filtrar productos' })
    await esperarCatalogos()
    await usuario.click(await screen.findByRole('button', { name: 'Quitar filtro Categoría: Cementos' }))
    await waitFor(() =>
      expect(ultimaConsulta(espia)).toEqual({ busqueda: 'gris', activo: 'true', pagina: '1', por_pagina: '20' }),
    )
    expect(within(barraFiltros()).getByLabelText('Categoría')).toHaveValue('')
  })

  it('si la consulta falla, muestra el error del backend y "Reintentar" vuelve a pedir', async () => {
    let intentos = 0
    const espia = simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': () => {
        intentos += 1
        return intentos === 1
          ? respuestaJson({ detail: 'El servicio está ocupado. Inténtalo de nuevo en unos segundos.' }, 503)
          : respuestaJson(pagina([productoResumen()]))
      },
    })
    const usuario = renderizarEn('/productos')
    expect(await screen.findByText('El servicio está ocupado. Inténtalo de nuevo en unos segundos.')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('link', { name: 'Cemento gris 42.5 kg' })).toBeInTheDocument()
    expect(screen.queryByText('El servicio está ocupado. Inténtalo de nuevo en unos segundos.')).not.toBeInTheDocument()
    expect(llamadasA(espia, 'GET /api/v1/productos')).toHaveLength(2)
  })
})

describe('Página de productos: alta', () => {
  it('valida en el navegador, envía los decimales como texto y abre el detalle', async () => {
    const creado = productoDetalle({ id: 42, codigo_interno: 'CEM-002', nombre: 'Cemento blanco' })
    const espia = simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': () => respuestaJson(pagina([productoResumen()])),
      'POST /api/v1/productos': () => respuestaJson(creado, 201),
      'GET /api/v1/productos/42': () => respuestaJson(creado),
      'GET /api/v1/productos/42/movimientos': () => respuestaJson(PAGINA_VACIA),
    })
    const usuario = renderizarEn('/productos')
    await screen.findByRole('link', { name: 'Cemento gris 42.5 kg' })

    await usuario.click(screen.getByRole('button', { name: 'Registrar producto' }))
    const formulario = await screen.findByRole('form', { name: 'Datos del producto' })
    const enviar = within(formulario).getByRole('button', { name: 'Registrar producto' })

    // Vacío: los errores aparecen junto a cada campo y no se llama al backend.
    await usuario.click(enviar)
    // El código interno no se pide: lo asigna el sistema.
    expect(within(formulario).queryByLabelText('Código interno')).not.toBeInTheDocument()
    expect(within(formulario).getByText('Escribe el nombre del producto.')).toBeInTheDocument()
    expect(within(formulario).getByText('Elige la medida en la que se cuentan las existencias.')).toBeInTheDocument()
    // Reorden y existencias iniciales no traen un 0 escrito: se piden de forma explícita.
    expect(within(formulario).getAllByText('Este dato es obligatorio.')).toHaveLength(2)
    expect(within(formulario).getByLabelText('Nombre')).toHaveAttribute('aria-invalid', 'true')
    expect(within(formulario).getByLabelText('Nombre')).toHaveFocus()

    await usuario.type(within(formulario).getByLabelText('Nombre'), 'Cemento blanco')
    await usuario.selectOptions(within(formulario).getByLabelText('Medida base'), 'Saco (sco)')
    // La etiqueta muestra la unidad elegida.
    const reorden = within(formulario).getByLabelText('Punto de reorden (sco)')
    const iniciales = within(formulario).getByLabelText('Existencias iniciales (sco)')
    await usuario.clear(reorden)
    await usuario.type(reorden, '5.5')
    await usuario.clear(iniciales)
    await usuario.type(iniciales, '21.12345')

    // Una cantidad inválida también se detiene en el navegador.
    await usuario.click(enviar)
    expect(within(formulario).getByText('Admite hasta 10 cifras enteras y 4 decimales.')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/productos')).toHaveLength(0)

    await usuario.clear(iniciales)
    await usuario.type(iniciales, '21.25')
    await usuario.click(within(formulario).getByRole('button', { name: 'Agregar código de proveedor' }))
    await usuario.selectOptions(within(formulario).getByLabelText('Proveedor 1'), 'Ferretería El Clavo')
    await usuario.type(within(formulario).getByLabelText('Código 1'), 'FC-BL')
    await usuario.type(within(formulario).getByLabelText(/^Unidades por medida 1/), '0.5')
    await usuario.click(enviar)

    // Tras crear, se abre la ficha del producto nuevo.
    expect(await screen.findByRole('heading', { level: 1, name: 'Cemento blanco' })).toBeInTheDocument()
    const [alta] = llamadasA(espia, 'POST /api/v1/productos')
    expect(alta.cuerpo).toEqual({
      codigo_interno: null,
      nombre: 'Cemento blanco',
      descripcion: null,
      categoria_id: null,
      unidad_base_id: 2,
      punto_reorden: '5.5',
      existencias_iniciales: '21.25',
      codigos_proveedor: [{ proveedor_id: 7, codigo: 'FC-BL', factor_conversion: '0.5' }],
    })
    expect(screen.getByText('Producto registrado')).toBeInTheDocument()
    await waitFor(() => expect(llamadasA(espia, 'GET /api/v1/productos/42')).toHaveLength(1))
  })

  it('un error del backend en un campo se muestra en el formulario', async () => {
    simularApi({
      ...CATALOGOS,
      'POST /api/v1/productos': () => {
        const mensaje = 'La medida no existe o está desactivada.'
        return respuestaJson({ detail: mensaje, errores: [{ campo: 'unidad_base_id', mensaje }] }, 422)
      },
    })
    const usuario = renderizarEn('/productos')
    await screen.findByText('No hay productos activos')
    await usuario.click(screen.getAllByRole('button', { name: 'Registrar producto' })[0])
    const formulario = await screen.findByRole('form', { name: 'Datos del producto' })
    await usuario.type(within(formulario).getByLabelText('Nombre'), 'Duplicado')
    await usuario.selectOptions(within(formulario).getByLabelText('Medida base'), 'Unidad (und)')
    await usuario.type(within(formulario).getByLabelText('Punto de reorden (und)'), '0')
    await usuario.type(within(formulario).getByLabelText('Existencias iniciales (und)'), '0')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar producto' }))

    // El mensaje aparece en la alerta general y junto al campo, que queda marcado.
    expect(await within(formulario).findAllByText('La medida no existe o está desactivada.')).toHaveLength(2)
    expect(within(formulario).getByLabelText('Medida base')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('form', { name: 'Datos del producto' })).toBeInTheDocument()
  })
})

describe('Página de productos: catálogos que no cargan', () => {
  it('si falla una consulta de catálogos, el alta muestra el error y se puede reintentar (no carga sin fin)', async () => {
    let fallar = true
    simularApi({
      ...CATALOGOS,
      'GET /api/v1/proveedores': () =>
        fallar
          ? respuestaJson({ detail: 'Error interno del servidor.' }, 500)
          : respuestaJson(pagina([proveedor()])),
    })
    const usuario = renderizarEn('/productos')
    expect(
      await screen.findByText('No se pudieron cargar las categorías, medidas y proveedores de los filtros'),
    ).toBeInTheDocument()

    await usuario.click(screen.getAllByRole('button', { name: 'Registrar producto' })[0])
    const dialogo = await screen.findByRole('dialog', { name: 'Registrar producto' })
    expect(within(dialogo).getByText('No se pudieron cargar las categorías, medidas y proveedores')).toBeInTheDocument()
    expect(within(dialogo).queryByRole('status')).not.toBeInTheDocument()

    fallar = false
    await usuario.click(within(dialogo).getByRole('button', { name: 'Reintentar' }))
    expect(await within(dialogo).findByRole('form', { name: 'Datos del producto' })).toBeInTheDocument()
    expect(
      screen.queryByText('No se pudieron cargar las categorías, medidas y proveedores de los filtros'),
    ).not.toBeInTheDocument()
  })
})

describe('Página de productos: orden, paginación y URL', () => {
  it('pulsar un encabezado ordena por esa columna; pulsarlo de nuevo invierte el sentido', async () => {
    const espia = simularApi({ ...CATALOGOS, 'GET /api/v1/productos': () => respuestaJson(pagina([productoResumen()])) })
    const usuario = renderizarEn('/productos?pagina=2')
    await screen.findByRole('link', { name: 'Cemento gris 42.5 kg' })

    await usuario.click(screen.getByRole('button', { name: 'Existencias' }))
    await waitFor(() => expect(ultimaConsulta(espia)).toMatchObject({ orden: 'existencias', pagina: '1' }))
    expect(screen.getByRole('columnheader', { name: /Existencias/ })).toHaveAttribute('aria-sort', 'ascending')
    expect(screen.getByRole('columnheader', { name: /Producto/ })).toHaveAttribute('aria-sort', 'none')

    await usuario.click(screen.getByRole('button', { name: 'Existencias' }))
    await waitFor(() => expect(ultimaConsulta(espia).orden).toBe('-existencias'))
    expect(screen.getByRole('columnheader', { name: /Existencias/ })).toHaveAttribute('aria-sort', 'descending')

    // El nombre ya es el orden por defecto: pulsarlo lo invierte.
    await usuario.click(screen.getByRole('button', { name: 'Estado' }))
    await waitFor(() => expect(ultimaConsulta(espia).orden).toBe('estado'))
    // Acciones no se ordena.
    expect(screen.getByRole('columnheader', { name: 'Acciones' })).not.toHaveAttribute('aria-sort')
  })

  it('muestra el tramo visible y permite elegir cuántas filas ver por página', async () => {
    const filas = Array.from({ length: 20 }, (_, i) => productoResumen({ id: i + 1, nombre: `Producto ${i + 1}` }))
    const espia = simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': (_opciones, consulta) =>
        respuestaJson(
          consulta.get('por_pagina') === '50'
            ? { elementos: filas, total: 45, pagina: 1, por_pagina: 50, total_paginas: 1 }
            : { elementos: filas, total: 45, pagina: Number(consulta.get('pagina')), por_pagina: 20, total_paginas: 3 },
        ),
    })
    const usuario = renderizarEn('/productos?pagina=2')
    await screen.findByRole('link', { name: 'Producto 1' })
    const paginacion = screen.getByRole('navigation', { name: 'Paginación' })
    expect(paginacion).toHaveTextContent('21–40 de 45 productos')
    expect(paginacion).toHaveTextContent('Página 2 de 3')
    expect(await total('45 productos')).toBeInTheDocument()

    await usuario.selectOptions(within(paginacion).getByLabelText('Filas por página'), '50')
    await waitFor(() => expect(ultimaConsulta(espia)).toMatchObject({ por_pagina: '50', pagina: '1' }))
    // Todo cabe en una página: sin "Anterior" ni "Siguiente", pero se puede volver a 20 filas.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Siguiente' })).not.toBeInTheDocument())
    expect(screen.getByRole('navigation', { name: 'Paginación' })).toHaveTextContent('45 productos')
    expect(screen.getByLabelText('Filas por página')).toHaveValue('50')
  })

  it('si la URL cambia por fuera de la barra (enlace del menú), la búsqueda y los selectores la siguen', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos?categoria=1&busqueda=gris')
    await screen.findByRole('search', { name: 'Buscar y filtrar productos' })
    await esperarCatalogos()
    expect(within(barraFiltros()).getByLabelText('Categoría')).toHaveValue('1')
    expect(within(barraFiltros()).getByLabelText('Buscar')).toHaveValue('gris')

    await usuario.click(screen.getByRole('link', { name: 'Productos' }))
    await waitFor(() => expect(within(barraFiltros()).getByLabelText('Categoría')).toHaveValue(''))
    expect(within(barraFiltros()).getByLabelText('Buscar')).toHaveValue('')
    // La búsqueda borrada no vuelve a aplicarse sola al pasar la espera.
    await new Promise((resolver) => setTimeout(resolver, 400))
    expect(ultimaConsulta(espia)).toEqual({ activo: 'true', pagina: '1', por_pagina: '20' })
  })

  it('una página fuera de rango no dice que no hay productos: ofrece volver a la primera', async () => {
    const espia = simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': () =>
        respuestaJson({ elementos: [], total: 3, pagina: 99, por_pagina: 20, total_paginas: 1 }),
    })
    const usuario = renderizarEn('/productos?pagina=99')
    expect(await screen.findByText('Esta página no tiene productos')).toBeInTheDocument()
    expect(screen.queryByText('No hay productos activos')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Ir a la primera página' }))
    await waitFor(() => expect(llamadasA(espia, 'GET /api/v1/productos').at(-1)!.consulta.get('pagina')).not.toBe('99'))
  })

  it('"Volver" desde la ficha conserva la búsqueda, los filtros y el orden del listado', async () => {
    const producto = productoDetalle()
    const espia = simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': () => respuestaJson(pagina([productoResumen()])),
      'GET /api/v1/productos/5': () => respuestaJson(producto),
      'GET /api/v1/productos/5/movimientos': () => respuestaJson(PAGINA_VACIA),
    })
    const usuario = renderizarEn('/productos?busqueda=cemento&existencias=DISPONIBLE&orden=-codigo')
    await usuario.click(await screen.findByRole('link', { name: 'Abrir ficha de Cemento gris 42.5 kg' }))
    await screen.findByRole('heading', { level: 1, name: 'Cemento gris 42.5 kg' })

    const volver = within(screen.getByRole('main')).getByRole('link', { name: 'Productos' })
    expect(volver).toHaveAttribute('href', '/productos?busqueda=cemento&existencias=DISPONIBLE&orden=-codigo')
    await usuario.click(volver)
    await waitFor(() =>
      expect(ultimaConsulta(espia)).toEqual({
        busqueda: 'cemento',
        estado_existencias: 'DISPONIBLE',
        orden: '-codigo',
        pagina: '1',
        por_pagina: '20',
      }),
    )
  })
})

describe('Página de productos: operaciones desde la fila', () => {
  it('registra una salida sin salir del listado y lo vuelve a consultar', async () => {
    const espia = simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': () => respuestaJson(pagina([productoResumen()])),
      'POST /api/v1/productos/5/movimientos': () =>
        respuestaJson(resultadoMovimiento({ existencias_posterior: '19.5000' }), 201),
    })
    const usuario = renderizarEn('/productos')
    await screen.findByRole('link', { name: 'Cemento gris 42.5 kg' })
    const consultasAntes = llamadasA(espia, 'GET /api/v1/productos').length

    await usuario.click(within(filaDe('Cemento gris 42.5 kg')).getByRole('button', { name: 'Registrar salida de Cemento gris 42.5 kg' }))
    const formulario = await screen.findByRole('form', { name: 'Registrar salida' })
    await usuario.type(within(formulario).getByLabelText('Cantidad que sale (sco)'), '1.5')
    await usuario.type(within(formulario).getByLabelText('Motivo'), 'Consumo en obra')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar salida' }))

    expect(await screen.findByText('Salida registrada')).toBeInTheDocument()
    expect(screen.getByText('Cemento gris 42.5 kg: 19.5 sco. Estado: disponible.')).toBeInTheDocument()
    expect(llamadasA(espia, 'POST /api/v1/productos/5/movimientos')[0].cuerpo).toEqual({
      tipo: 'SALIDA',
      cantidad: '1.5',
      motivo: 'Consumo en obra',
    })
    await waitFor(() => expect(llamadasA(espia, 'GET /api/v1/productos').length).toBeGreaterThan(consultasAntes))
    expect(screen.queryByRole('form', { name: 'Registrar salida' })).not.toBeInTheDocument()
  })

  it('una salida que deja el producto agotado lo avisa y actualiza la campana', async () => {
    const espia = simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': () => respuestaJson(pagina([productoResumen()])),
      // El estado anterior y el posterior los devuelve el backend (RN-25).
      'POST /api/v1/productos/5/movimientos': () =>
        respuestaJson(
          resultadoMovimiento({
            existencias_posterior: '0.0000',
            estado_anterior: 'DISPONIBLE',
            estado_existencias: 'AGOTADO',
          }),
          201,
        ),
    })
    const usuario = renderizarEn('/productos')
    await screen.findByRole('link', { name: 'Cemento gris 42.5 kg' })
    const alertasAntes = llamadasA(espia, 'GET /api/v1/alertas').length

    await usuario.click(
      within(filaDe('Cemento gris 42.5 kg')).getByRole('button', {
        name: 'Registrar salida de Cemento gris 42.5 kg',
      }),
    )
    const formulario = await screen.findByRole('form', { name: 'Registrar salida' })
    await usuario.type(within(formulario).getByLabelText('Cantidad que sale (sco)'), '21')
    await usuario.type(within(formulario).getByLabelText('Motivo'), 'Consumo en obra')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar salida' }))

    expect(await screen.findByText('Cemento gris 42.5 kg quedó agotado')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Tiene una alerta crítica en la campana hasta que vuelva a haber existencias.',
      ),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(llamadasA(espia, 'GET /api/v1/alertas').length).toBeGreaterThan(alertasAntes),
    )
  })

  it('un producto inactivo solo ofrece abrir su ficha, y su fila se distingue', async () => {
    simularApi({
      ...CATALOGOS,
      'GET /api/v1/productos': () =>
        respuestaJson(
          pagina([
            productoResumen(),
            productoResumen({ id: 6, nombre: 'Cal hidratada', activo: false, estado_existencias: 'INACTIVO' }),
          ]),
        ),
    })
    renderizarEn('/productos?estado=todos')
    await screen.findByRole('link', { name: 'Cal hidratada' })

    const activo = filaDe('Cemento gris 42.5 kg')
    expect(within(activo).getByRole('button', { name: 'Ajustar por conteo Cemento gris 42.5 kg' })).toBeInTheDocument()
    expect(activo).not.toHaveClass('atenuada')

    const inactivo = filaDe('Cal hidratada')
    expect(inactivo).toHaveClass('atenuada')
    expect(within(inactivo).getByText('Inactivo')).toBeInTheDocument()
    expect(within(inactivo).queryByRole('button', { name: /Registrar salida|Ajustar por conteo/ })).not.toBeInTheDocument()
    expect(within(inactivo).getByRole('link', { name: 'Abrir ficha de Cal hidratada' })).toHaveAttribute('href', '/productos/6')
  })
})
