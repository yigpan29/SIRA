import { Link } from 'react-router'
import { reporteInventario } from '../../api/panel'
import { Boton } from '../../components/ui/Boton'
import { Campo, Selector } from '../../components/ui/Campo'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { PestanasFiltro, type OpcionPestana } from '../../components/ui/PestanasFiltro'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useConsulta } from '../../hooks/useConsulta'
import { conUnidad, formatearImporte } from '../../lib/cantidades'
import { siguienteOrden } from '../../lib/ordenListado'
import { InsigniaExistencias } from '../productos/InsigniaEstado'
import { PRESENTACION_ESTADO } from '../productos/presentacionEstado'
import { etiquetaOpcion, useCatalogosProducto } from '../productos/useCatalogosProducto'
import type { EstadoExistencias, ProductoResumen } from '../../types/inventario'
import {
  hayFiltrosReportes,
  ORDEN_INVENTARIO_POR_DEFECTO,
  type PropsReporte,
} from './filtrosReportes'
import estilos from './PaginaReportes.module.css'

const NOMBRES = { singular: 'producto', plural: 'productos' }

const icono = (estado: EstadoExistencias) => PRESENTACION_ESTADO[estado].icono

/**
 * Las pestañas acotan por estado, que es la pregunta con la que se abre este reporte:
 * «qué hay que comprar». «Todos» incluye los desactivados, que no tienen estado de
 * existencias (RN-26) y por eso no son una pestaña más de atención.
 */
const VISTAS: readonly OpcionPestana<EstadoExistencias | ''>[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'AGOTADO', etiqueta: 'Agotados', icono: icono('AGOTADO'), tono: 'critico' },
  {
    valor: 'REABASTECER',
    etiqueta: 'Por reabastecer',
    icono: icono('REABASTECER'),
    tono: 'advertencia',
  },
  { valor: 'DISPONIBLE', etiqueta: 'Disponibles', icono: icono('DISPONIBLE'), tono: 'exito' },
  { valor: 'INACTIVO', etiqueta: 'Inactivos', icono: icono('INACTIVO'), tono: 'neutro' },
]

/**
 * Reporte de inventario y puntos de reorden (RF-45).
 *
 * Es la consulta de Productos con los filtros del PRD §5.9: categoría, proveedor y estado.
 * El estado de cada fila lo trae el backend con la misma función que el listado, la campana
 * y el dashboard (RN-25), así que un recuento de aquí no puede discrepar de un indicador
 * del dashboard (CP-19). El punto de reorden va junto a las existencias y en la unidad base
 * del producto: una cifra sin su unidad no dice si faltan cinco sacos o cinco paletas.
 */
export function ReporteInventario({ filtros, aplicar, irA, limpiar }: PropsReporte) {
  const catalogos = useCatalogosProducto()
  const clave = JSON.stringify([
    filtros.categoria,
    filtros.proveedor,
    filtros.estadoExistencias,
    filtros.orden,
    filtros.pagina,
    filtros.porPagina,
  ])
  const consulta = useConsulta(
    (senal) =>
      reporteInventario(
        {
          categoria_id: filtros.categoria ? Number(filtros.categoria) : undefined,
          proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
          estado_existencias: filtros.estadoExistencias || undefined,
          orden: filtros.orden
            ? `${filtros.orden.descendente ? '-' : ''}${filtros.orden.campo}`
            : undefined,
          pagina: filtros.pagina,
          por_pagina: filtros.porPagina,
        },
        senal,
      ),
    [clave],
  )
  const datos = consulta.datos
  const conFiltros = hayFiltrosReportes(filtros)

  const nombreCategoria = catalogos.datos?.categorias.find(
    (categoria) => String(categoria.id) === filtros.categoria,
  )?.nombre
  const nombreProveedor = catalogos.datos?.proveedores.find(
    (proveedor) => String(proveedor.id) === filtros.proveedor,
  )?.nombre_comercial
  const aplicados: FiltroAplicado[] = []
  if (filtros.categoria) {
    aplicados.push({
      clave: 'categoria',
      nombre: 'Categoría',
      valor: nombreCategoria ?? `n.º ${filtros.categoria}`,
      alQuitar: () => aplicar({ categoria: '' }),
    })
  }
  if (filtros.proveedor) {
    aplicados.push({
      clave: 'proveedor',
      nombre: 'Proveedor',
      valor: nombreProveedor ?? `n.º ${filtros.proveedor}`,
      alQuitar: () => aplicar({ proveedor: '' }),
    })
  }

  const columnas: ColumnaTabla<ProductoResumen>[] = [
    {
      clave: 'codigo',
      encabezado: 'Código',
      orden: 'codigo',
      celda: (producto) => <span className={estilos.codigo}>{producto.codigo_interno}</span>,
    },
    {
      clave: 'nombre',
      encabezado: 'Producto',
      orden: 'nombre',
      celda: (producto) => (
        <Link to={`/productos/${producto.id}`} className={estilos.enlaceFila}>
          {producto.nombre}
        </Link>
      ),
    },
    {
      clave: 'categoria',
      encabezado: 'Categoría',
      prioridad: 'secundaria',
      celda: (producto) =>
        producto.categoria ? (
          producto.categoria.nombre
        ) : (
          <span className={estilos.tenue}>Sin categoría</span>
        ),
    },
    {
      clave: 'existencias',
      encabezado: 'Existencias',
      orden: 'existencias',
      alineacion: 'fin',
      celda: (producto) => (
        <span className={estilos.cifraFuerte}>
          {conUnidad(producto.existencias, producto.unidad_base.abreviatura)}
        </span>
      ),
    },
    {
      clave: 'punto_reorden',
      encabezado: 'Punto de reorden',
      orden: 'punto_reorden',
      alineacion: 'fin',
      celda: (producto) => (
        <span className={estilos.cifra}>
          {conUnidad(producto.punto_reorden, producto.unidad_base.abreviatura)}
        </span>
      ),
    },
    {
      clave: 'costo',
      encabezado: 'Costo habitual',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (producto) =>
        producto.costo_habitual ? (
          // Por unidad base y sin impuesto, como en la ficha del producto (RN-12).
          <span className={estilos.cifra}>{formatearImporte(producto.costo_habitual)}</span>
        ) : (
          // Nulo mientras no haya una compra normal confirmada: nunca un 0 (RN-15).
          <span className={estilos.tenue}>Sin registrar</span>
        ),
    },
    {
      clave: 'estado',
      encabezado: 'Estado',
      orden: 'estado',
      celda: (producto) => <InsigniaExistencias estado={producto.estado_existencias} />,
    },
  ]

  const vacio =
    datos && datos.total > 0
      ? {
          // Página fuera de rango (p. ej. un enlace viejo con ?pagina=99).
          titulo: 'Esta página no tiene productos',
          descripcion: `El reporte tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => irA(1)}>Ir a la primera página</Boton>,
        }
      : conFiltros
        ? {
            titulo: 'Ningún producto coincide con los filtros',
            descripcion:
              'Revisa la categoría, el proveedor o el estado. Los filtros se combinan entre sí.',
            accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
          }
        : {
            titulo: 'Todavía no hay productos registrados',
            descripcion: (
              <>
                El reporte se llena con el catálogo. Empieza en{' '}
                <Link to="/productos">Productos</Link>.
              </>
            ),
          }

  return (
    <>
      <form
        className={estilos.herramientas}
        role="search"
        aria-label="Filtrar el reporte de inventario"
        onSubmit={(evento) => evento.preventDefault()}
      >
        <Campo etiqueta="Categoría" opcional>
          <Selector
            value={filtros.categoria}
            onChange={(evento) => aplicar({ categoria: evento.target.value })}
            disabled={catalogos.datos === null}
          >
            <option value="">Todas</option>
            {catalogos.datos?.categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {etiquetaOpcion(categoria.nombre, categoria.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Proveedor" opcional>
          <Selector
            value={filtros.proveedor}
            onChange={(evento) => aplicar({ proveedor: evento.target.value })}
            disabled={catalogos.datos === null}
          >
            <option value="">Todos</option>
            {catalogos.datos?.proveedores.map((proveedor) => (
              <option key={proveedor.id} value={proveedor.id}>
                {etiquetaOpcion(proveedor.nombre_comercial, proveedor.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
      </form>

      <Tabla
        titulo="Inventario y puntos de reorden"
        tituloVisible={false}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(producto) => producto.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        orden={filtros.orden ?? ORDEN_INVENTARIO_POR_DEFECTO}
        alOrdenar={(campo) =>
          aplicar({ orden: siguienteOrden(filtros.orden ?? ORDEN_INVENTARIO_POR_DEFECTO, campo) })
        }
        filaAtenuada={(producto) => !producto.activo}
        pestanas={
          <PestanasFiltro
            etiqueta="Estado de existencias"
            opciones={VISTAS}
            valor={filtros.estadoExistencias}
            alCambiar={(estadoExistencias) => aplicar({ estadoExistencias })}
          />
        }
        barra={
          <FiltrosAplicados
            total={datos ? datos.total : null}
            nombres={NOMBRES}
            filtros={aplicados}
            hayFiltros={conFiltros}
            alLimpiar={limpiar}
          />
        }
        pie={
          datos && (
            <Paginacion
              pagina={datos.pagina}
              totalPaginas={datos.total_paginas}
              total={datos.total}
              porPagina={filtros.porPagina}
              nombres={NOMBRES}
              alCambiar={irA}
              alCambiarPorPagina={(porPagina) => aplicar({ porPagina })}
            />
          )
        }
        vacio={vacio}
      />
    </>
  )
}
