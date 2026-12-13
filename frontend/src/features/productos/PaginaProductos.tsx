import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ClipboardCheck, FileText, PackageMinus, Plus, Tags } from 'lucide-react'
import { listarProductos } from '../../api/inventario'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { CampoBusqueda } from '../../components/ui/CampoBusqueda'
import { Campo, Selector } from '../../components/ui/Campo'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EnlaceIcono } from '../../components/ui/EnlaceIcono'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { PestanasFiltro, type OpcionPestana } from '../../components/ui/PestanasFiltro'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { moduloDe } from '../../routes/modulos'
import { conUnidad } from '../../lib/cantidades'
import { siguienteOrden } from '../../lib/ordenListado'
import type { ProductoDetalle, ProductoResumen, ResultadoMovimiento } from '../../types/inventario'
import { avisoCambioEstado } from '../alertas/avisoCambioEstado'
import { useAlertas } from '../alertas/contextoAlertas'
import { DialogoMovimiento, type TipoOperacion } from './DialogoMovimiento'
import {
  aConsulta,
  escribirFiltros,
  hayFiltros,
  leerFiltros,
  ORDEN_PRODUCTOS_POR_DEFECTO,
  type FiltrosUrlProductos,
  type VistaProductos,
} from './filtrosProductos'
import { FormularioProducto } from './FormularioProducto'
import { GestionCatalogos } from './GestionCatalogos'
import { InsigniaExistencias } from './InsigniaEstado'
import { PRESENTACION_ESTADO } from './presentacionEstado'
import { etiquetaOpcion, useCatalogosProducto } from './useCatalogosProducto'
import estilos from './PaginaProductos.module.css'

const icono = (estado: keyof typeof PRESENTACION_ESTADO) => PRESENTACION_ESTADO[estado].icono

/** Las vistas del listado, de la de uso diario a la de consulta. */
const VISTAS: readonly OpcionPestana<VistaProductos>[] = [
  { valor: 'activos', etiqueta: 'Activos' },
  { valor: 'AGOTADO', etiqueta: 'Agotados', icono: icono('AGOTADO'), tono: 'critico' },
  { valor: 'REABASTECER', etiqueta: 'Por reabastecer', icono: icono('REABASTECER'), tono: 'advertencia' },
  { valor: 'DISPONIBLE', etiqueta: 'Disponibles', icono: icono('DISPONIBLE'), tono: 'exito' },
  { valor: 'inactivos', etiqueta: 'Inactivos', icono: icono('INACTIVO'), tono: 'neutro' },
  { valor: 'todos', etiqueta: 'Todos' },
]

/** Estado vacío de una vista sin búsqueda ni filtros: dice qué significa que no haya nada. */
const VACIO_DE_VISTA: Record<Exclude<VistaProductos, 'activos'>, { titulo: string; descripcion: string }> = {
  AGOTADO: { titulo: 'Ningún producto agotado', descripcion: 'Todos los productos activos tienen existencias.' },
  REABASTECER: {
    titulo: 'Ningún producto por reabastecer',
    descripcion: 'Ningún producto activo está en su punto de reorden o por debajo.',
  },
  DISPONIBLE: {
    titulo: 'Ningún producto disponible',
    descripcion: 'Todos los productos activos están agotados o por reabastecer.',
  },
  inactivos: { titulo: 'No hay productos desactivados', descripcion: 'Los productos que desactives aparecerán aquí.' },
  todos: { titulo: 'Aún no hay productos', descripcion: 'Registra el primero con su código, medida base y existencias.' },
}

const NOMBRES = { singular: 'producto', plural: 'productos' }

const MODULO = moduloDe('/productos')

/**
 * Catálogo de productos (RF-09 a RF-16). Arriba, la búsqueda y los filtros de categoría y
 * proveedor, que se aplican solos; sobre la tabla, las vistas por estado; en cada fila, las
 * operaciones diarias (salida y ajuste) y el acceso a la ficha. Todo queda en la URL.
 */
export function PaginaProductos() {
  useTituloDocumento(MODULO.titulo)
  const { avisar } = useAvisos()
  const { recargar: recargarAlertas } = useAlertas()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const [parametros, setParametros] = useSearchParams()
  const filtros = leerFiltros(parametros)
  const clave = parametros.toString()
  const [altaAbierta, setAltaAbierta] = useState(false)
  const [catalogosAbiertos, setCatalogosAbiertos] = useState(false)
  const [operacion, setOperacion] = useState<{ tipo: TipoOperacion; producto: ProductoResumen } | null>(null)

  const catalogos = useCatalogosProducto()
  const consulta = useConsulta((senal) => listarProductos(aConsulta(leerFiltros(parametros)), senal), [clave])

  // Cambiar un filtro, el orden o las filas por página vuelve a la primera página.
  const aplicar = (cambios: Partial<FiltrosUrlProductos>) =>
    setParametros(escribirFiltros({ ...filtros, pagina: 1, ...cambios }))
  const limpiar = () => aplicar({ busqueda: '', categoria: '', proveedor: '', vista: 'activos' })

  const alCrear = (producto: ProductoDetalle) => {
    setAltaAbierta(false)
    avisar({ tono: 'exito', mensaje: 'Producto registrado', detalle: `${producto.codigo_interno} ${producto.nombre}` })
    navegar(`/productos/${producto.id}`)
  }

  const alRegistrarMovimiento = (resultado: ResultadoMovimiento) => {
    const producto = operacion?.producto
    setOperacion(null)
    if (producto) {
      const existencias = conUnidad(resultado.existencias_posterior, producto.unidad_base.abreviatura)
      avisar({
        tono: 'exito',
        mensaje: resultado.tipo === 'SALIDA' ? 'Salida registrada' : 'Ajuste registrado',
        detalle: `${producto.nombre}: ${existencias}. Estado: ${PRESENTACION_ESTADO[resultado.estado_existencias].texto.toLowerCase()}.`,
      })
      // Si el movimiento cruzó el punto de reorden, se dice aparte: es lo que hay que
      // atender después de registrarlo (RF-08).
      const cambio = avisoCambioEstado(
        producto.nombre,
        resultado.estado_anterior,
        resultado.estado_existencias,
      )
      if (cambio) avisar(cambio)
    }
    consulta.recargar()
    // El contador de la campana mira las mismas existencias (RN-22).
    recargarAlertas()
  }

  // La ficha recibe la URL del listado para que "Volver" conserve búsqueda, filtros y página.
  const enlaceFicha = (p: ProductoResumen) => ({
    to: `/productos/${p.id}`,
    state: { desdeListado: ubicacion.search },
  })

  const columnas: ColumnaTabla<ProductoResumen>[] = [
    {
      clave: 'codigo',
      encabezado: 'Código',
      orden: 'codigo',
      celda: (p) => <span className={estilos.codigo}>{p.codigo_interno}</span>,
    },
    {
      clave: 'nombre',
      encabezado: 'Producto',
      orden: 'nombre',
      celda: (p) => (
        <div className={estilos.nombre}>
          <Link {...enlaceFicha(p)} className={estilos.enlace}>
            {p.nombre}
          </Link>
          <span className={estilos.secundario}>{p.categoria?.nombre ?? 'Sin categoría'}</span>
        </div>
      ),
    },
    {
      clave: 'estado',
      encabezado: 'Estado',
      orden: 'estado',
      celda: (p) => <InsigniaExistencias estado={p.estado_existencias} />,
    },
    {
      clave: 'existencias',
      encabezado: 'Existencias',
      orden: 'existencias',
      alineacion: 'fin',
      celda: (p) => <span className={estilos.cifra}>{conUnidad(p.existencias, p.unidad_base.abreviatura)}</span>,
    },
    {
      clave: 'reorden',
      encabezado: 'Punto de reorden',
      orden: 'punto_reorden',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (p) => conUnidad(p.punto_reorden, p.unidad_base.abreviatura),
    },
    {
      clave: 'acciones',
      encabezado: 'Acciones',
      alineacion: 'fin',
      celda: (p) => (
        <div className={estilos.acciones}>
          {p.activo && (
            <>
              <BotonIcono
                etiqueta={`Registrar salida de ${p.nombre}`}
                icono={<PackageMinus aria-hidden="true" size={16} />}
                ladoTooltip="izquierda"
                onClick={() => setOperacion({ tipo: 'SALIDA', producto: p })}
              />
              <BotonIcono
                etiqueta={`Ajustar por conteo ${p.nombre}`}
                icono={<ClipboardCheck aria-hidden="true" size={16} />}
                ladoTooltip="izquierda"
                onClick={() => setOperacion({ tipo: 'AJUSTE', producto: p })}
              />
            </>
          )}
          <EnlaceIcono
            {...enlaceFicha(p)}
            etiqueta={`Abrir ficha de ${p.nombre}`}
            icono={<FileText aria-hidden="true" size={16} />}
            ladoTooltip="izquierda"
          />
        </div>
      ),
    },
  ]

  const datos = consulta.datos
  const conFiltros = hayFiltros(filtros)
  const soloVista = filtros.busqueda === '' && filtros.categoria === '' && filtros.proveedor === ''

  const nombreCategoria = catalogos.datos?.categorias.find((c) => String(c.id) === filtros.categoria)?.nombre
  const nombreProveedor = catalogos.datos?.proveedores.find((p) => String(p.id) === filtros.proveedor)?.nombre_comercial
  const aplicados: FiltroAplicado[] = []
  if (filtros.busqueda) {
    aplicados.push({
      clave: 'busqueda',
      nombre: 'Búsqueda',
      valor: filtros.busqueda,
      alQuitar: () => aplicar({ busqueda: '' }),
    })
  }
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

  const registrar = (
    <Boton variante="primario" icono={<Plus aria-hidden="true" size={16} />} onClick={() => setAltaAbierta(true)}>
      Registrar producto
    </Boton>
  )

  const vacio =
    datos && datos.total > 0
      ? {
          // Página fuera de rango (p. ej. un enlace viejo con ?pagina=99).
          titulo: 'Esta página no tiene productos',
          descripcion: `La lista tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => aplicar({})}>Ir a la primera página</Boton>,
        }
      : !conFiltros
        ? {
            // La vista inicial solo muestra activos: puede haber productos desactivados.
            titulo: 'No hay productos activos',
            descripcion:
              'Registra cada producto con su código, medida base y existencias iniciales; antes, crea al menos una medida en "Categorías y medidas". Los desactivados están en la pestaña Inactivos.',
            accion: registrar,
          }
        : soloVista && filtros.vista !== 'activos'
          ? { ...VACIO_DE_VISTA[filtros.vista], accion: filtros.vista === 'todos' ? registrar : undefined }
          : {
              titulo: 'Ningún producto coincide',
              descripcion: 'Revisa la búsqueda o quita algún filtro. Los filtros se combinan entre sí.',
              accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
            }

  return (
    <>
      <EncabezadoPagina
        titulo={MODULO.titulo}
        descripcion={MODULO.descripcion}
        icono={<MODULO.icono strokeWidth={1.75} />}
        acciones={
          <>
            <Boton icono={<Tags aria-hidden="true" size={16} />} onClick={() => setCatalogosAbiertos(true)}>
              Categorías y medidas
            </Boton>
            {registrar}
          </>
        }
      />

      {catalogos.error && (
        <div className={estilos.aviso}>
          <Alerta
            tono="error"
            titulo="No se pudieron cargar las categorías, medidas y proveedores de los filtros"
            accion={<Boton onClick={catalogos.recargar}>Reintentar</Boton>}
          >
            {catalogos.error}
          </Alerta>
        </div>
      )}

      <form
        className={estilos.herramientas}
        role="search"
        aria-label="Buscar y filtrar productos"
        onSubmit={(evento) => evento.preventDefault()}
      >
        <CampoBusqueda
          etiqueta="Buscar"
          placeholder="Nombre, código interno o código de proveedor"
          valor={filtros.busqueda}
          alBuscar={(busqueda) => aplicar({ busqueda })}
        />
        <Campo etiqueta="Categoría">
          <Selector value={filtros.categoria} onChange={(e) => aplicar({ categoria: e.target.value })}>
            <option value="">Todas</option>
            {catalogos.datos?.categorias.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {etiquetaOpcion(c.nombre, c.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Proveedor">
          <Selector value={filtros.proveedor} onChange={(e) => aplicar({ proveedor: e.target.value })}>
            <option value="">Todos</option>
            {catalogos.datos?.proveedores.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {etiquetaOpcion(p.nombre_comercial, p.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
      </form>

      <Tabla
        titulo="Productos"
        tituloVisible={false}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(p) => p.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        orden={filtros.orden ?? ORDEN_PRODUCTOS_POR_DEFECTO}
        alOrdenar={(campo) => aplicar({ orden: siguienteOrden(filtros.orden ?? ORDEN_PRODUCTOS_POR_DEFECTO, campo) })}
        filaAtenuada={(p) => !p.activo}
        pestanas={
          <PestanasFiltro
            etiqueta="Estado de los productos"
            opciones={VISTAS}
            valor={filtros.vista}
            alCambiar={(vista) => aplicar({ vista })}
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
              alCambiar={(pagina) => aplicar({ pagina })}
              alCambiarPorPagina={(porPagina) => aplicar({ porPagina })}
            />
          )
        }
        vacio={vacio}
      />

      {operacion && (
        <DialogoMovimiento
          abierto
          tipo={operacion.tipo}
          producto={operacion.producto}
          alCerrar={() => setOperacion(null)}
          alRegistrar={alRegistrarMovimiento}
        />
      )}
      <FormularioProducto
        abierto={altaAbierta}
        producto={null}
        catalogos={catalogos.datos}
        errorCatalogos={catalogos.error}
        alReintentarCatalogos={catalogos.recargar}
        alCerrar={() => setAltaAbierta(false)}
        alGuardar={alCrear}
      />
      <GestionCatalogos
        abierto={catalogosAbiertos}
        alCerrar={() => {
          setCatalogosAbiertos(false)
          catalogos.recargar()
          consulta.recargar()
        }}
      />
    </>
  )
}
