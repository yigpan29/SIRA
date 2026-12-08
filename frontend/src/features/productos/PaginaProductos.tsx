import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Plus, Tags } from 'lucide-react'
import { listarProductos } from '../../api/inventario'
import { BarraFiltros } from '../../components/ui/BarraFiltros'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { Paginacion } from '../../components/ui/Paginacion'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { moduloDe } from '../../routes/modulos'
import { conUnidad } from '../../lib/cantidades'
import type { ProductoDetalle, ProductoResumen } from '../../types/inventario'
import {
  aConsulta,
  escribirFiltros,
  FILTROS_VACIOS,
  hayFiltros,
  leerFiltros,
  type FiltroEstadoRegistro,
  type FiltrosUrlProductos,
} from './filtrosProductos'
import { FormularioProducto } from './FormularioProducto'
import { GestionCatalogos } from './GestionCatalogos'
import { InsigniaExistencias } from './InsigniaEstado'
import { OPCIONES_ESTADO_EXISTENCIAS } from './presentacionEstado'
import { etiquetaOpcion, useCatalogosProducto } from './useCatalogosProducto'
import estilos from './PaginaProductos.module.css'

const OPCIONES_ESTADO_REGISTRO = [
  { valor: 'activos', etiqueta: 'Activos' },
  { valor: 'inactivos', etiqueta: 'Inactivos' },
  { valor: 'todos', etiqueta: 'Activos e inactivos' },
]

const MODULO = moduloDe('/productos')

/**
 * Catálogo de productos (RF-09 a RF-16): listado con búsqueda y filtros combinables, alta de
 * productos y administración de categorías y unidades. El detalle, los movimientos y las
 * salidas o ajustes están en `/productos/:id`.
 */
export function PaginaProductos() {
  useTituloDocumento(MODULO.titulo)
  const { avisar } = useAvisos()
  const navegar = useNavigate()
  const [parametros, setParametros] = useSearchParams()
  const filtros = leerFiltros(parametros)
  const clave = parametros.toString()
  const [borrador, setBorrador] = useState<FiltrosUrlProductos>(filtros)
  // Si la URL cambia por fuera de la barra (Atrás, un enlace), el borrador la sigue: si no,
  // los selectores mostrarían filtros que ya no se aplican y "Aplicar" los volvería a poner.
  const [claveBorrador, setClaveBorrador] = useState(clave)
  if (claveBorrador !== clave) {
    setClaveBorrador(clave)
    setBorrador(filtros)
  }
  const [altaAbierta, setAltaAbierta] = useState(false)
  const [catalogosAbiertos, setCatalogosAbiertos] = useState(false)

  const catalogos = useCatalogosProducto()
  const consulta = useConsulta((senal) => listarProductos(aConsulta(leerFiltros(parametros)), senal), [clave])

  const aplicar = (siguientes: FiltrosUrlProductos) => setParametros(escribirFiltros(siguientes))
  const cambiar = <K extends keyof FiltrosUrlProductos>(campo: K, valor: FiltrosUrlProductos[K]) =>
    setBorrador((previo) => ({ ...previo, [campo]: valor }))
  const limpiar = () => {
    setBorrador(FILTROS_VACIOS)
    aplicar(FILTROS_VACIOS)
  }

  const alCrear = (producto: ProductoDetalle) => {
    setAltaAbierta(false)
    avisar({ tono: 'exito', mensaje: 'Producto registrado', detalle: `${producto.codigo_interno} ${producto.nombre}` })
    navegar(`/productos/${producto.id}`)
  }

  const columnas: ColumnaTabla<ProductoResumen>[] = [
    { clave: 'codigo', encabezado: 'Código', celda: (p) => <span className={estilos.codigo}>{p.codigo_interno}</span> },
    {
      clave: 'nombre',
      encabezado: 'Producto',
      celda: (p) => (
        <div className={estilos.nombre}>
          <Link to={`/productos/${p.id}`} className={estilos.enlace}>
            {p.nombre}
          </Link>
          <span className={estilos.secundario}>{p.categoria?.nombre ?? 'Sin categoría'}</span>
        </div>
      ),
    },
    {
      clave: 'existencias',
      encabezado: 'Existencias',
      alineacion: 'fin',
      celda: (p) => <span className={estilos.cifra}>{conUnidad(p.existencias, p.unidad_base.abreviatura)}</span>,
    },
    {
      clave: 'reorden',
      encabezado: 'Punto de reorden',
      alineacion: 'fin',
      celda: (p) => conUnidad(p.punto_reorden, p.unidad_base.abreviatura),
    },
    { clave: 'estado', encabezado: 'Estado', celda: (p) => <InsigniaExistencias estado={p.estado_existencias} /> },
  ]

  const datos = consulta.datos
  const conFiltros = hayFiltros(filtros)

  return (
    <>
      <EncabezadoPagina
        titulo={MODULO.titulo}
        descripcion={MODULO.descripcion}
        icono={<MODULO.icono strokeWidth={1.75} />}
        acciones={
          <>
            <Boton icono={<Tags aria-hidden="true" size={16} />} onClick={() => setCatalogosAbiertos(true)}>
              Categorías y unidades
            </Boton>
            <Boton variante="primario" icono={<Plus aria-hidden="true" size={16} />} onClick={() => setAltaAbierta(true)}>
              Registrar producto
            </Boton>
          </>
        }
      />

      {catalogos.error && (
        <div className={estilos.aviso}>
          <Alerta
            tono="error"
            titulo="No se pudieron cargar las categorías, unidades y proveedores de los filtros"
            accion={<Boton onClick={catalogos.recargar}>Reintentar</Boton>}
          >
            {catalogos.error}
          </Alerta>
        </div>
      )}
      <BarraFiltros
        etiqueta="Filtrar productos"
        alAplicar={() => aplicar({ ...borrador, pagina: 1 })}
        alLimpiar={limpiar}
      >
        <Campo etiqueta="Buscar">
          <EntradaTexto
            type="search"
            placeholder="Nombre, código interno o de proveedor"
            value={borrador.busqueda}
            onChange={(e) => cambiar('busqueda', e.target.value)}
            maxLength={200}
          />
        </Campo>
        <Campo etiqueta="Categoría">
          <Selector value={borrador.categoria} onChange={(e) => cambiar('categoria', e.target.value)}>
            <option value="">Todas</option>
            {catalogos.datos?.categorias.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {etiquetaOpcion(c.nombre, c.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Proveedor">
          <Selector value={borrador.proveedor} onChange={(e) => cambiar('proveedor', e.target.value)}>
            <option value="">Todos</option>
            {catalogos.datos?.proveedores.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {etiquetaOpcion(p.nombre_comercial, p.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Estado del producto">
          <Selector
            value={borrador.estado}
            onChange={(e) => {
              const estado = e.target.value as FiltroEstadoRegistro
              // "Activos" y existencias "Inactivo" se excluyen: no se dejan combinados.
              setBorrador((previo) => ({
                ...previo,
                estado,
                existencias: estado === 'activos' && previo.existencias === 'INACTIVO' ? '' : previo.existencias,
              }))
            }}
            opciones={OPCIONES_ESTADO_REGISTRO}
          />
        </Campo>
        <Campo etiqueta="Existencias">
          <Selector
            value={borrador.existencias}
            onChange={(e) => {
              const existencias = e.target.value as FiltrosUrlProductos['existencias']
              // El estado INACTIVO solo lo tienen productos desactivados: con "Activos" la lista
              // saldría siempre vacía, así que el estado del producto pasa a incluirlos.
              setBorrador((previo) => ({
                ...previo,
                existencias,
                estado: existencias === 'INACTIVO' && previo.estado === 'activos' ? 'todos' : previo.estado,
              }))
            }}
          >
            <option value="">Todos los estados</option>
            {OPCIONES_ESTADO_EXISTENCIAS.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.etiqueta}
              </option>
            ))}
          </Selector>
        </Campo>
      </BarraFiltros>

      <Tabla
        titulo={datos ? `Productos (${datos.total})` : 'Productos'}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(p) => p.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        vacio={
          datos && datos.total > 0
            ? {
                // Página fuera de rango (p. ej. un enlace viejo con ?pagina=99).
                titulo: 'Esta página no tiene productos',
                descripcion: `La lista tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
                accion: <Boton onClick={() => aplicar({ ...filtros, pagina: 1 })}>Ir a la primera página</Boton>,
              }
            : conFiltros
            ? {
                titulo: 'Ningún producto coincide con los filtros',
                descripcion: 'Los filtros se combinan: quita alguno o incluye los productos inactivos.',
                accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
              }
            : {
                // La vista inicial solo muestra activos: puede haber productos desactivados.
                titulo: 'No hay productos activos',
                descripcion:
                  'Registra cada producto con su código, unidad base y existencias iniciales; antes, crea al menos una unidad en "Categorías y unidades". Los desactivados se consultan con el filtro Estado del producto.',
                accion: (
                  <Boton variante="primario" onClick={() => setAltaAbierta(true)}>
                    Registrar producto
                  </Boton>
                ),
              }
        }
      />
      {datos && (
        <Paginacion
          pagina={datos.pagina}
          totalPaginas={datos.total_paginas}
          alCambiar={(pagina) => aplicar({ ...filtros, pagina })}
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
