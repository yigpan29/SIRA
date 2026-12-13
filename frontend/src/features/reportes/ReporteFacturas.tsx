import { useState } from 'react'
import { Link } from 'react-router'
import { Paperclip } from 'lucide-react'
import { reporteFacturas } from '../../api/panel'
import { BarraFiltros } from '../../components/ui/BarraFiltros'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useConsulta } from '../../hooks/useConsulta'
import { formatearImporte } from '../../lib/cantidades'
import { formatearFechaSola } from '../../lib/fechas'
import { siguienteOrden } from '../../lib/ordenListado'
import { useCatalogosProducto, etiquetaOpcion } from '../productos/useCatalogosProducto'
import { InsigniaEstadoFactura } from '../facturas/InsigniasFactura'
import type { FacturaResumen, OrdenFacturas } from '../../types/facturas'
import {
  hayFiltrosReportes,
  ORDEN_FACTURAS_POR_DEFECTO,
  type PropsReporte,
} from './filtrosReportes'
import { SelectorProducto } from './SelectorProducto'
import estilos from './PaginaReportes.module.css'

const NOMBRES = { singular: 'factura', plural: 'facturas' }

/**
 * Reporte de facturas registradas (RF-46), por proveedor, producto y período.
 *
 * Es la consulta del módulo de Facturas con esos tres filtros, así que las filas y los
 * importes son los mismos que allí; el número enlaza a la factura, que es donde están sus
 * líneas y su documento. Las canceladas no aparecen: no registraron nada en el inventario
 * (RF-39), y para verlas está su filtro de estado en el módulo.
 *
 * El período es la fecha **impresa** en el documento, no la de registro: es la que se busca
 * cuando se cuadra un mes con el proveedor. Una factura sin fecha legible no entra en un
 * período, y por eso se ve al consultar sin rango.
 */
export function ReporteFacturas({ filtros, aplicar, irA, limpiar }: PropsReporte) {
  const catalogos = useCatalogosProducto()
  const clave = JSON.stringify([
    filtros.proveedor,
    filtros.producto,
    filtros.desde,
    filtros.hasta,
    filtros.orden,
    filtros.pagina,
    filtros.porPagina,
  ])
  const consulta = useConsulta(
    (senal) =>
      reporteFacturas(
        {
          proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
          producto_id: filtros.producto ? Number(filtros.producto) : undefined,
          desde: filtros.desde || undefined,
          hasta: filtros.hasta || undefined,
          orden: filtros.orden
            ? ((`${filtros.orden.descendente ? '-' : ''}${filtros.orden.campo}`) as OrdenFacturas)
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

  // Las fechas se editan y se aplican al pulsar, no en cada tecla: un rango a medio
  // escribir ("desde" sin "hasta") devolvería un reporte que nadie pidió.
  const [desde, setDesde] = useState(filtros.desde)
  const [hasta, setHasta] = useState(filtros.hasta)
  const rangoInvertido = desde !== '' && hasta !== '' && desde > hasta

  const nombreProveedor = catalogos.datos?.proveedores.find(
    (proveedor) => String(proveedor.id) === filtros.proveedor,
  )?.nombre_comercial
  const aplicados: FiltroAplicado[] = []
  if (filtros.proveedor) {
    aplicados.push({
      clave: 'proveedor',
      nombre: 'Proveedor',
      valor: nombreProveedor ?? `n.º ${filtros.proveedor}`,
      alQuitar: () => aplicar({ proveedor: '' }),
    })
  }
  if (filtros.producto) {
    aplicados.push({
      clave: 'producto',
      nombre: 'Producto',
      valor: `n.º ${filtros.producto}`,
      alQuitar: () => aplicar({ producto: '' }),
    })
  }
  if (filtros.desde) {
    aplicados.push({
      clave: 'desde',
      nombre: 'Desde',
      valor: formatearFechaSola(filtros.desde),
      alQuitar: () => {
        setDesde('')
        aplicar({ desde: '' })
      },
    })
  }
  if (filtros.hasta) {
    aplicados.push({
      clave: 'hasta',
      nombre: 'Hasta',
      valor: formatearFechaSola(filtros.hasta),
      alQuitar: () => {
        setHasta('')
        aplicar({ hasta: '' })
      },
    })
  }

  const columnas: ColumnaTabla<FacturaResumen>[] = [
    {
      clave: 'numero',
      encabezado: 'N.º de factura',
      orden: 'numero',
      celda: (factura) => (
        <Link to={`/facturas/${factura.id}`} className={estilos.enlaceFila}>
          {factura.numero_original ?? <span className={estilos.tenue}>Sin número</span>}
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
          <span className={estilos.tenue}>No legible</span>
        ),
    },
    {
      clave: 'proveedor',
      encabezado: 'Proveedor',
      celda: (factura) =>
        factura.proveedor ? (
          factura.proveedor.nombre_comercial
        ) : (
          <span className={estilos.tenue}>Sin proveedor</span>
        ),
    },
    {
      clave: 'productos',
      encabezado: 'Productos',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (factura) => (
        <span className={estilos.cifra}>
          {factura.lineas_incluidas === factura.total_lineas
            ? factura.total_lineas
            : `${factura.lineas_incluidas} de ${factura.total_lineas}`}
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
          <span className={estilos.cifraFuerte}>{formatearImporte(factura.total)}</span>
        ) : (
          <span className={estilos.tenue}>No legible</span>
        ),
    },
    {
      clave: 'estado',
      encabezado: 'Estado',
      celda: (factura) => (
        <span className={estilos.cifra}>
          <InsigniaEstadoFactura estado={factura.estado} />
          {factura.tiene_archivo && (
            <Paperclip aria-label="Tiene el documento original adjunto" size={14} />
          )}
        </span>
      ),
    },
  ]

  const vacio =
    datos && datos.total > 0
      ? {
          titulo: 'Esta página no tiene facturas',
          descripcion: `El reporte tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => irA(1)}>Ir a la primera página</Boton>,
        }
      : conFiltros
        ? {
            titulo: 'Ninguna factura coincide con los filtros',
            descripcion:
              'Prueba con otro proveedor, otro producto o un período más amplio. Una factura sin fecha legible no entra en ningún período.',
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
          }

  return (
    <>
      <BarraFiltros
        etiqueta="Filtrar el reporte de facturas"
        alAplicar={() => {
          if (!rangoInvertido) aplicar({ desde, hasta })
        }}
        alLimpiar={
          conFiltros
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
        <SelectorProducto valor={filtros.producto} alCambiar={(producto) => aplicar({ producto })} />
        <Campo etiqueta="Desde" opcional>
          <EntradaTexto
            type="date"
            value={desde}
            max={hasta || undefined}
            onChange={(evento) => setDesde(evento.target.value)}
          />
        </Campo>
        <Campo
          etiqueta="Hasta"
          opcional
          error={rangoInvertido ? 'La fecha final no puede ser anterior a la inicial.' : null}
        >
          <EntradaTexto
            type="date"
            value={hasta}
            min={desde || undefined}
            onChange={(evento) => setHasta(evento.target.value)}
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
