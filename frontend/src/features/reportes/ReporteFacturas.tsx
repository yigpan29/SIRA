import { useState } from 'react'
import { Link } from 'react-router'
import { Paperclip } from 'lucide-react'
import { reporteEntradas, reporteFacturas } from '../../api/panel'
import { BarraFiltros } from '../../components/ui/BarraFiltros'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useConsulta } from '../../hooks/useConsulta'
import { formatearImporte } from '../../lib/cantidades'
import { formatearFechaHora, formatearFechaSola } from '../../lib/fechas'
import { siguienteOrden } from '../../lib/ordenListado'
import { useCatalogosProducto, etiquetaOpcion } from '../productos/useCatalogosProducto'
import { InsigniaEstadoFactura } from '../facturas/InsigniasFactura'
import type { FacturaResumen } from '../../types/facturas'
import type { EntradaResumen, EstadoEntrada, OrigenEntrada } from '../../types/entradas'
import { InsigniaEstadoEntrada } from '../entradas/InsigniasEntrada'
import {
  consultaEntradasReporte,
  consultaFacturas,
  hayFiltrosReportes,
  ORDEN_FACTURAS_POR_DEFECTO,
  type PropsReporte,
} from './filtrosReportes'
import { SelectorProducto } from './SelectorProducto'
import estilos from './PaginaReportes.module.css'

interface RegistroReporte {
  id: number
  referencia: string
  enlace: string
  fecha: string | null
  proveedor: FacturaResumen['proveedor']
  total: string | null
  total_lineas: number
  lineas_incluidas: number
  estado: EstadoEntrada
  tiene_archivo: boolean
  origen?: OrigenEntrada
  numeroFactura?: string | null
}

function filaFactura(f: FacturaResumen): RegistroReporte {
  return { ...f, referencia: f.numero_original ?? 'Sin número', enlace: `/facturas/${f.id}`, estado: f.estado }
}

function filaEntrada(e: EntradaResumen): RegistroReporte {
  return { ...e, referencia: `Entrada n.º ${e.id}`, enlace: `/entradas/${e.id}`,
    numeroFactura: e.numero_factura, estado: e.estado, lineas_incluidas: e.total_lineas, tiene_archivo: e.nombre_archivo !== null }
}

export function ReporteFacturas(props: PropsReporte) {
  return <ReporteRegistros {...props} tipo="facturas" />
}

export function ReporteEntradas(props: PropsReporte) {
  return <ReporteRegistros {...props} tipo="entradas" />
}

function ReporteRegistros({ filtros, aplicar, irA, limpiar, tipo }: PropsReporte & { tipo: 'entradas' | 'facturas' }) {
  const esEntradas = tipo === 'entradas'
  const NOMBRES = esEntradas ? { singular: 'entrada', plural: 'entradas' } : { singular: 'factura', plural: 'facturas' }
  const titulo = esEntradas ? 'Entradas de inventario' : 'Facturas registradas'
  const catalogos = useCatalogosProducto()
  const clave = JSON.stringify([
    filtros.estadoEntrada, filtros.origenEntrada,
    filtros.proveedor,
    filtros.producto,
    filtros.desde,
    filtros.hasta,
    filtros.orden,
    filtros.pagina,
    filtros.porPagina,
  ])
  const consulta = useConsulta(
    async (senal) => {
      if (esEntradas) {
        const pagina = await reporteEntradas(consultaEntradasReporte(filtros), senal)
        return { ...pagina, elementos: pagina.elementos.map(filaEntrada) }
      }
      const pagina = await reporteFacturas(consultaFacturas(filtros), senal)
      return { ...pagina, elementos: pagina.elementos.map(filaFactura) }
    },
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
  if (esEntradas && filtros.origenEntrada) aplicados.push({ clave: 'origen', nombre: 'Origen', valor: filtros.origenEntrada === 'MANUAL' ? 'Manual' : 'Por factura (IA)', alQuitar: () => aplicar({ origenEntrada: '' }) })
  if (esEntradas && filtros.estadoEntrada) aplicados.push({ clave: 'estado', nombre: 'Estado', valor: filtros.estadoEntrada.replaceAll('_', ' '), alQuitar: () => aplicar({ estadoEntrada: '' }) })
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

  const columnas: ColumnaTabla<RegistroReporte>[] = [
    {
      clave: 'numero',
      encabezado: esEntradas ? 'Entrada' : 'N.º de factura',
      orden: esEntradas ? undefined : 'numero',
      celda: (factura) => (
        <Link to={factura.enlace} className={estilos.enlaceFila}>
          {factura.referencia}
        </Link>
      ),
    },
    {
      clave: 'fecha',
      encabezado: 'Fecha',
      orden: 'fecha',
      celda: (factura) =>
        factura.fecha ? (
          esEntradas ? formatearFechaHora(factura.fecha) : formatearFechaSola(factura.fecha)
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
      encabezado: esEntradas ? 'Líneas' : 'Productos',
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
      orden: esEntradas ? undefined : 'total',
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
          {esEntradas ? <InsigniaEstadoEntrada estado={factura.estado} /> : <InsigniaEstadoFactura estado={factura.estado as FacturaResumen['estado']} />}
          {factura.tiene_archivo && (
            <Paperclip aria-label="Tiene el documento original adjunto" size={14} />
          )}
        </span>
      ),
    },
  ]

  if (esEntradas) columnas.splice(1, 0, {
    clave: 'origen', encabezado: 'Origen',
    celda: (fila) => fila.origen === 'MANUAL' ? 'Manual' : 'Por factura (IA)',
  }, {
    clave: 'factura', encabezado: 'Factura',
    celda: (fila) => fila.numeroFactura ?? 'Sin factura',
  })

  const vacio =
    datos && datos.total > 0
      ? {
          titulo: `Esta página no tiene ${NOMBRES.plural}`,
          descripcion: `El reporte tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => irA(1)}>Ir a la primera página</Boton>,
        }
      : conFiltros
        ? {
            titulo: esEntradas ? 'Ninguna entrada coincide con los filtros' : 'Ninguna factura coincide con los filtros',
            descripcion:
              esEntradas ? 'Prueba con otro proveedor, producto, estado, origen o período.' : 'Prueba con otro proveedor, otro producto o un período más amplio. Una factura sin fecha legible no entra en ningún período.',
            accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
          }
        : {
            titulo: esEntradas ? 'Todavía no hay entradas de inventario' : 'Todavía no hay facturas registradas',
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
        etiqueta={esEntradas ? "Filtrar el reporte de entradas" : "Filtrar el reporte de facturas"}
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
        {esEntradas && <>
          <Campo etiqueta="Origen" opcional>
            <Selector value={filtros.origenEntrada} onChange={e => aplicar({ origenEntrada: e.target.value as OrigenEntrada | '' })}
              opciones={[{ valor: '', etiqueta: 'Todos' }, { valor: 'MANUAL', etiqueta: 'Manual' }, { valor: 'IA', etiqueta: 'Por factura (IA)' }]} />
          </Campo>
          <Campo etiqueta="Estado" opcional>
            <Selector value={filtros.estadoEntrada} onChange={e => aplicar({ estadoEntrada: e.target.value as EstadoEntrada | '' })}
              opciones={[{ valor: '', etiqueta: 'Todos' }, { valor: 'BORRADOR', etiqueta: 'Sin procesar' }, { valor: 'PROCESANDO', etiqueta: 'Procesando' }, { valor: 'PENDIENTE_REVISION', etiqueta: 'Por revisar' }, { valor: 'CONFIRMADA', etiqueta: 'Confirmada' }, { valor: 'CANCELADA', etiqueta: 'Cancelada' }, { valor: 'REVERTIDA', etiqueta: 'Revertida' }]} />
          </Campo>
        </>}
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
        titulo={titulo}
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
