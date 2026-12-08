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

const barraFiltros = () => screen.getByRole('search', { name: 'Filtrar productos' })
const filaDe = (nombre: string) => screen.getByRole('link', { name: nombre }).closest('tr')!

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
    expect(screen.getByRole('table', { name: 'Productos (2)' })).toBeInTheDocument()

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

  it('por defecto pide solo los productos activos de la página 1', async () => {
    const espia = simularApi(CATALOGOS)
    renderizarEn('/productos')
    await screen.findByText('No hay productos activos')
    const [primera] = llamadasA(espia, 'GET /api/v1/productos')
    expect(Object.fromEntries(primera.consulta)).toEqual({ activo: 'true', pagina: '1' })
  })

  it('aplicar los filtros combinados envía todos los parámetros en una sola petición', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos')
    await screen.findByText('No hay productos activos')
    await esperarCatalogos()

    const barra = barraFiltros()
    await usuario.type(within(barra).getByLabelText('Buscar'), 'cemento')
    await usuario.selectOptions(within(barra).getByLabelText('Categoría'), 'Cementos')
    await usuario.selectOptions(within(barra).getByLabelText('Proveedor'), 'Pinturas del Istmo')
    await usuario.selectOptions(within(barra).getByLabelText('Estado del producto'), 'Inactivos')
    await usuario.selectOptions(within(barra).getByLabelText('Existencias'), 'Agotado')
    // Cambiar los selectores no consulta todavía: se aplica con el botón.
    const antes = llamadasA(espia, 'GET /api/v1/productos').length
    await usuario.click(within(barra).getByRole('button', { name: 'Aplicar filtros' }))

    await screen.findByText('Ningún producto coincide con los filtros')
    const llamadas = llamadasA(espia, 'GET /api/v1/productos')
    expect(llamadas).toHaveLength(antes + 1)
    expect(Object.fromEntries(llamadas.at(-1)!.consulta)).toEqual({
      busqueda: 'cemento',
      categoria_id: '1',
      proveedor_id: '8',
      activo: 'false',
      estado_existencias: 'AGOTADO',
      pagina: '1',
    })
  })

  it('un filtro en la URL inicial se envía al backend (CP-17)', async () => {
    const espia = simularApi(CATALOGOS)
    renderizarEn('/productos?proveedor=7&estado=todos')
    await screen.findByText('Ningún producto coincide con los filtros')
    const llamadas = llamadasA(espia, 'GET /api/v1/productos')
    expect(llamadas).toHaveLength(1)
    // "todos": sin el parámetro activo.
    expect(Object.fromEntries(llamadas[0].consulta)).toEqual({ proveedor_id: '7', pagina: '1' })

    await esperarCatalogos()
    expect(within(barraFiltros()).getByLabelText('Proveedor')).toHaveValue('7')
    expect(within(barraFiltros()).getByLabelText('Estado del producto')).toHaveValue('todos')
  })

  it('sin filtros y sin productos, invita a registrar el primero', async () => {
    simularApi(CATALOGOS)
    renderizarEn('/productos')
    expect(await screen.findByText('No hay productos activos')).toBeInTheDocument()
    expect(screen.queryByText('Ningún producto coincide con los filtros')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Registrar producto' })).toHaveLength(2)
  })

  it('con filtros y sin resultados, ofrece limpiarlos y vuelve a consultar sin ellos', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos?busqueda=inexistente')
    expect(await screen.findByText('Ningún producto coincide con los filtros')).toBeInTheDocument()
    expect(screen.queryByText('No hay productos activos')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    await screen.findByText('No hay productos activos')
    expect(Object.fromEntries(llamadasA(espia, 'GET /api/v1/productos').at(-1)!.consulta)).toEqual({
      activo: 'true',
      pagina: '1',
    })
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
    expect(within(formulario).getByText('Escribe el código interno.')).toBeInTheDocument()
    expect(within(formulario).getByText('Escribe el nombre del producto.')).toBeInTheDocument()
    expect(within(formulario).getByText('Elige la unidad en la que se cuentan las existencias.')).toBeInTheDocument()
    // Reorden y existencias iniciales no traen un 0 escrito: se piden de forma explícita.
    expect(within(formulario).getAllByText('Este dato es obligatorio.')).toHaveLength(2)
    expect(within(formulario).getByLabelText('Código interno')).toHaveAttribute('aria-invalid', 'true')
    expect(within(formulario).getByLabelText('Código interno')).toHaveFocus()

    await usuario.type(within(formulario).getByLabelText('Código interno'), 'cem-002')
    await usuario.type(within(formulario).getByLabelText('Nombre'), 'Cemento blanco')
    await usuario.selectOptions(within(formulario).getByLabelText('Unidad base'), 'Saco (sco)')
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
    await usuario.type(within(formulario).getByLabelText(/^Factor 1/), '0.5')
    await usuario.click(enviar)

    // Tras crear, se abre la ficha del producto nuevo.
    expect(await screen.findByRole('heading', { level: 1, name: 'Cemento blanco' })).toBeInTheDocument()
    const [alta] = llamadasA(espia, 'POST /api/v1/productos')
    expect(alta.cuerpo).toEqual({
      codigo_interno: 'cem-002',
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

  it('un 409 del backend (código repetido) se muestra en el formulario', async () => {
    simularApi({
      ...CATALOGOS,
      'POST /api/v1/productos': () => {
        const mensaje = 'Ya existe un producto con el código interno «CEM-001».'
        return respuestaJson({ detail: mensaje, errores: [{ campo: 'codigo_interno', mensaje }] }, 409)
      },
    })
    const usuario = renderizarEn('/productos')
    await screen.findByText('No hay productos activos')
    await usuario.click(screen.getAllByRole('button', { name: 'Registrar producto' })[0])
    const formulario = await screen.findByRole('form', { name: 'Datos del producto' })
    await usuario.type(within(formulario).getByLabelText('Código interno'), 'CEM-001')
    await usuario.type(within(formulario).getByLabelText('Nombre'), 'Duplicado')
    await usuario.selectOptions(within(formulario).getByLabelText('Unidad base'), 'Unidad (und)')
    await usuario.type(within(formulario).getByLabelText('Punto de reorden (und)'), '0')
    await usuario.type(within(formulario).getByLabelText('Existencias iniciales (und)'), '0')
    await usuario.click(within(formulario).getByRole('button', { name: 'Registrar producto' }))

    // El mensaje aparece en la alerta general y junto al campo, que queda marcado.
    expect(await within(formulario).findAllByText('Ya existe un producto con el código interno «CEM-001».')).toHaveLength(2)
    expect(within(formulario).getByLabelText('Código interno')).toHaveAttribute('aria-invalid', 'true')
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
      await screen.findByText('No se pudieron cargar las categorías, unidades y proveedores de los filtros'),
    ).toBeInTheDocument()

    await usuario.click(screen.getAllByRole('button', { name: 'Registrar producto' })[0])
    const dialogo = await screen.findByRole('dialog', { name: 'Registrar producto' })
    expect(within(dialogo).getByText('No se pudieron cargar las categorías, unidades y proveedores')).toBeInTheDocument()
    expect(within(dialogo).queryByRole('status')).not.toBeInTheDocument()

    fallar = false
    await usuario.click(within(dialogo).getByRole('button', { name: 'Reintentar' }))
    expect(await within(dialogo).findByRole('form', { name: 'Datos del producto' })).toBeInTheDocument()
    expect(
      screen.queryByText('No se pudieron cargar las categorías, unidades y proveedores de los filtros'),
    ).not.toBeInTheDocument()
  })
})

describe('Página de productos: URL y paginación', () => {
  it('si la URL cambia por fuera de la barra (enlace del menú), los selectores la siguen', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos?categoria=1')
    await screen.findByRole('search', { name: 'Filtrar productos' })
    await esperarCatalogos()
    expect(within(barraFiltros()).getByLabelText('Categoría')).toHaveValue('1')

    await usuario.click(screen.getByRole('link', { name: 'Productos' }))
    await waitFor(() => expect(within(barraFiltros()).getByLabelText('Categoría')).toHaveValue(''))
    // "Aplicar" ya no vuelve a poner la categoría que se quitó.
    await usuario.click(within(barraFiltros()).getByRole('button', { name: 'Aplicar filtros' }))
    const ultima = llamadasA(espia, 'GET /api/v1/productos').at(-1)!
    expect(ultima.consulta.has('categoria_id')).toBe(false)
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

  it('elegir existencias "Inactivo" con "Activos" incluye los inactivos (la combinación saldría siempre vacía)', async () => {
    const espia = simularApi(CATALOGOS)
    const usuario = renderizarEn('/productos')
    await screen.findByRole('search', { name: 'Filtrar productos' })
    await esperarCatalogos()
    const barra = barraFiltros()
    await usuario.selectOptions(within(barra).getByLabelText('Existencias'), 'INACTIVO')
    expect(within(barra).getByLabelText('Estado del producto')).toHaveValue('todos')
    await usuario.click(within(barra).getByRole('button', { name: 'Aplicar filtros' }))
    await waitFor(() => {
      const ultima = llamadasA(espia, 'GET /api/v1/productos').at(-1)!
      expect(ultima.consulta.get('estado_existencias')).toBe('INACTIVO')
      expect(ultima.consulta.has('activo')).toBe(false)
    })

    // Volver a "Activos" quita el filtro "Inactivo".
    await usuario.selectOptions(within(barra).getByLabelText('Estado del producto'), 'activos')
    expect(within(barra).getByLabelText('Existencias')).toHaveValue('')
  })
})
