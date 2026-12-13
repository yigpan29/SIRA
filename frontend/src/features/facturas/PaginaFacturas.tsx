import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Paperclip } from 'lucide-react'
import { listarFacturas } from '../../api/facturas'
import { listarProveedores } from '../../api/inventario'
import { Boton } from '../../components/ui/Boton'
import { BarraFiltros } from '../../components/ui/BarraFiltros'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { CampoBusqueda } from '../../components/ui/CampoBusqueda'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { formatearImporte } from '../../lib/cantidades'
import { formatearFechaSola } from '../../lib/fechas'
import { siguienteOrden } from '../../lib/ordenListado'
import { moduloDe } from '../../routes/modulos'
import type { FacturaResumen } from '../../types/facturas'
import { InsigniaEstadoFactura } from './InsigniasFactura'
import {
  consultaFacturas,
  escribirFiltrosFacturas,
  hayFiltrosFacturas,
  leerFiltrosFacturas,
  ORDEN_FACTURAS_POR_DEFECTO,
  type FiltrosUrlFacturas,
} from './filtrosFacturas'
import estilos from './PaginaFacturas.module.css'

const MODULO = moduloDe('/facturas')
const NOMBRES = { singular: 'factura', plural: 'facturas' }
const PROVEEDORES_POR_PAGINA = 100

/**
 * Facturas registradas (RF-36, RF-37, RF-39).
 *
 * Aquí solo hay documentos que ya pasaron por una entrada: confirmados o revertidos; los
 * cancelados se ven al filtrar por ese estado. Un borrador en revisión no es todavía una factura y vive en Entradas de
 * inventario, que es donde se corrige.
 *
 * Los filtros viven en la URL, así que una búsqueda se puede guardar o compartir y el
 * botón Atrás del navegador funciona como se espera.
 */
export function PaginaFacturas() {
  const [parametros, setParametros] = useSearchParams()
  const clave = parametros.toString()
  const filtros = leerFiltrosFacturas(parametros)
  useTituloDocumento(MODULO.titulo)

  const consulta = useConsulta(
    (senal) => listarFacturas(consultaFacturas(leerFiltrosFacturas(parametros)), senal),
    [clave],
  )
  const datos = consulta.datos
  const proveedores = useConsulta(
    (senal) => listarProveedores({ por_pagina: PROVEEDORES_POR_PAGINA }, senal),
    [],
  )

  const aplicar = (cambios: Partial<FiltrosUrlFacturas>) =>
    setParametros(escribirFiltrosFacturas({ ...filtros, pagina: 1, ...cambios }))
  const limpiar = () =>
    setParametros(
      escribirFiltrosFacturas({
        ...filtros,
        pagina: 1,
        busqueda: '',
        proveedorId: null,
        productoId: null,
        desde: '',
        hasta: '',
        estado: null,
      }),
    )

  // Las fechas se editan en la barra y se aplican al pulsar, no en cada tecla: un rango
  // a medio escribir ("desde" sin "hasta") devolvería una lista que nadie pidió.
  const [desde, setDesde] = useState(filtros.desde)
  const [hasta, setHasta] = useState(filtros.hasta)

  const nombreProveedor = proveedores.datos?.elementos.find((p) => p.id === filtros.proveedorId)
  const aplicados: FiltroAplicado[] = [
    filtros.busqueda && {
      clave: 'busqueda',
      nombre: 'Búsqueda',
      valor: filtros.busqueda,
      alQuitar: () => aplicar({ busqueda: '' }),
    },
    filtros.proveedorId && {
      clave: 'proveedor',
      nombre: 'Proveedor',
      valor: nombreProveedor?.nombre_comercial ?? `n.º ${filtros.proveedorId}`,
      alQuitar: () => aplicar({ proveedorId: null }),
    },
    filtros.productoId && {
      clave: 'producto',
      nombre: 'Producto',
      valor: `n.º ${filtros.productoId}`,
      alQuitar: () => aplicar({ productoId: null }),
    },
    filtros.desde && {
      clave: 'desde',
      nombre: 'Desde',
      valor: formatearFechaSola(filtros.desde),
      alQuitar: () => {
        setDesde('')
        aplicar({ desde: '' })
      },
    },
    filtros.hasta && {
      clave: 'hasta',
      nombre: 'Hasta',
      valor: formatearFechaSola(filtros.hasta),
      alQuitar: () => {
        setHasta('')
        aplicar({ hasta: '' })
      },
    },
    filtros.estado && {
      clave: 'estado',
      nombre: 'Estado',
      valor: filtros.estado,
      alQuitar: () => aplicar({ estado: null }),
    },
  ].filter((filtro): filtro is FiltroAplicado => Boolean(filtro))

  const columnas: ColumnaTabla<FacturaResumen>[] = [
    {
      clave: 'numero',
      encabezado: 'N.º de factura',
      orden: 'numero',
      celda: (factura) => (
        <Link
          className={estilos.numero}
          to={`/facturas/${factura.id}`}
          state={{ desdeListado: `?${clave}` }}
        >
          {factura.numero_original ?? <span className={estilos.sinDato}>Sin número</span>}
        </Link>
      ),
    },
    {
      clave: 'fecha',
      encabezado: 'Fecha',
      orden: 'fecha',
      celda: (factura) =>
        factura.fecha ? (
          formatearFechaSola(factura.fecha)
        ) : (
          <span className={estilos.sinDato}>No legible</span>
        ),
    },
    {
      clave: 'proveedor',
      encabezado: 'Proveedor',
      celda: (factura) =>
        factura.proveedor ? (
          factura.proveedor.nombre_comercial
        ) : (
          <span className={estilos.sinDato}>Sin proveedor</span>
        ),
    },
    {
      clave: 'productos',
      encabezado: 'Productos',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (factura) => (
        <span className={estilos.lineas}>
          {factura.lineas_incluidas === factura.total_lineas
            ? `${factura.total_lineas}`
            : `${factura.lineas_incluidas} de ${factura.total_lineas}`}
          {factura.lineas_incluidas !== factura.total_lineas && (
            <span className={estilos.nota}>con líneas excluidas</span>
          )}
        </span>
      ),
    },
    {
      clave: 'total',
      encabezado: 'Total',
      orden: 'total',
      alineacion: 'fin',
      celda: (factura) =>
        factura.total ? (
          formatearImporte(factura.total)
        ) : (
          <span className={estilos.sinDato}>No legible</span>
        ),
    },
    {
      clave: 'estado',
      encabezado: 'Estado',
      celda: (factura) => (
        <span className={estilos.estado}>
          <InsigniaEstadoFactura estado={factura.estado} />
          {factura.tiene_archivo && (
            <span className={estilos.adjunto} title="Tiene el documento original adjunto">
              <Paperclip aria-hidden="true" size={14} />
              Con documento
            </span>
          )}
        </span>
      ),
    },
  ]

  const vacio =
    datos && datos.total > 0
      ? {
          titulo: 'Esta página no tiene facturas',
          descripcion: `La lista tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => aplicar({})}>Ir a la primera página</Boton>,
        }
      : hayFiltrosFacturas(filtros)
        ? {
            titulo: 'Ninguna factura coincide con los filtros',
            descripcion: 'Prueba con otro número, otro proveedor o un rango de fechas más amplio.',
            accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
          }
        : {
            titulo: 'Todavía no hay facturas registradas',
            descripcion: (
              <>
                Una factura se registra al confirmar su entrada de mercancía. Empieza en{' '}
                <Link to="/entradas">Entradas de inventario</Link>.
              </>
            ),
            accion: undefined,
          }

  return (
    <>
      <EncabezadoPagina
        titulo={MODULO.titulo}
        descripcion={MODULO.descripcion}
        icono={<MODULO.icono strokeWidth={1.75} />}
      />

      <div className={estilos.busqueda}>
        <CampoBusqueda
          etiqueta="Buscar"
          placeholder="Número de factura o nombre del proveedor"
          valor={filtros.busqueda}
          alBuscar={(busqueda) => aplicar({ busqueda })}
        />
      </div>

      <BarraFiltros
        etiqueta="Filtrar facturas"
        alAplicar={() => aplicar({ desde, hasta })}
        alLimpiar={
          hayFiltrosFacturas(filtros)
            ? () => {
                setDesde('')
                setHasta('')
                limpiar()
              }
            : undefined
        }
      >
        <Campo etiqueta="Proveedor" opcional>
          <Selector
            value={filtros.proveedorId ? String(filtros.proveedorId) : ''}
            onChange={(evento) =>
              aplicar({ proveedorId: evento.target.value ? Number(evento.target.value) : null })
            }
          >
            <option value="">Todos</option>
            {proveedores.datos?.elementos.map((proveedor) => (
              <option key={proveedor.id} value={proveedor.id}>
                {proveedor.nombre_comercial}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Desde" opcional>
          <EntradaTexto type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </Campo>
        <Campo etiqueta="Hasta" opcional>
          <EntradaTexto type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </Campo>
        <Campo etiqueta="Estado" opcional>
          <Selector
            value={filtros.estado ?? ''}
            onChange={(evento) =>
              aplicar({ estado: (evento.target.value || null) as FiltrosUrlFacturas['estado'] })
            }
            opciones={[
              { valor: '', etiqueta: 'Sin las canceladas' },
              { valor: 'CONFIRMADA', etiqueta: 'Confirmada' },
              { valor: 'CANCELADA', etiqueta: 'Cancelada' },
              { valor: 'REVERTIDA', etiqueta: 'Revertida' },
            ]}
          />
        </Campo>
      </BarraFiltros>

      <Tabla
        titulo="Facturas registradas"
        tituloVisible={false}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(factura) => factura.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        orden={filtros.orden ?? ORDEN_FACTURAS_POR_DEFECTO}
        alOrdenar={(campo) =>
          aplicar({ orden: siguienteOrden(filtros.orden ?? ORDEN_FACTURAS_POR_DEFECTO, campo) })
        }
        filaAtenuada={(factura) => factura.estado === 'CANCELADA'}
        barra={
          <FiltrosAplicados
            total={datos ? datos.total : null}
            nombres={NOMBRES}
            filtros={aplicados}
            hayFiltros={hayFiltrosFacturas(filtros)}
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
              alCambiar={(pagina) => setParametros(escribirFiltrosFacturas({ ...filtros, pagina }))}
              alCambiarPorPagina={(porPagina) => aplicar({ porPagina })}
            />
          )
        }
        vacio={vacio}
      />

    </>
  )
}
