import { Link, useLocation, useParams } from 'react-router'
import { ChevronLeft, FileText, Paperclip, SearchX } from 'lucide-react'
import { consultarFactura, urlDocumentoFactura } from '../../api/facturas'
import { Boton } from '../../components/ui/Boton'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EnlaceBoton } from '../../components/ui/EnlaceBoton'
import { EstadoVacio } from '../../components/ui/EstadoVacio'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Insignia } from '../../components/ui/Insignia'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { conUnidad, formatearCantidad, formatearImporte, restar } from '../../lib/cantidades'
import { formatearFechaHora, formatearFechaSola } from '../../lib/fechas'
import type { LineaFactura } from '../../types/facturas'
import { DatoLeido, ValorLeido } from '../entradas/DatoLeido'
import { PRESENTACION_TIPO_COSTO } from '../entradas/presentacionCosto'
import { VisorDocumento } from '../entradas/VisorDocumento'
import { InsigniaEstadoFactura } from './InsigniasFactura'
import { PRESENTACION_ESTADO_FACTURA } from './presentacionFactura'
import estilos from './PaginaFactura.module.css'

/**
 * Una factura registrada: sus datos, sus líneas y su documento original (RF-37, RF-38).
 *
 * Es una pantalla de consulta. Un documento confirmado no se edita: si hubo un error se
 * revierte la entrada, que deja rastro (RN-09). Las líneas excluidas siguen aquí, marcadas
 * como tales, porque formaban parte del documento aunque no movieran inventario (RF-30).
 */
export function PaginaFactura() {
  const { id } = useParams<{ id: string }>()
  const numero = Number(id)
  const consulta = useConsulta((senal) => consultarFactura(numero, senal), [numero])
  const factura = consulta.datos

  useTituloDocumento(
    factura ? `Factura ${factura.numero_original ?? `n.º ${factura.id}`}` : 'Factura',
  )

  if (consulta.cargando && !factura) return <IndicadorCarga texto="Cargando la factura…" />

  if (!factura) {
    return (
      <>
        <EnlaceVolver />
        <EstadoVacio
          icono={<SearchX size={24} strokeWidth={1.75} />}
          titulo={consulta.estadoError === 404 ? 'Esta factura no existe' : 'No se pudo cargar la factura'}
          descripcion={
            consulta.estadoError === 404
              ? 'Puede que el enlace esté incompleto, o que el documento siga en revisión y todavía no sea una factura registrada.'
              : (consulta.error ?? 'Vuelve a intentarlo en un momento.')
          }
          accion={
            consulta.estadoError === 404 ? (
              <EnlaceBoton to="/facturas">Ir a las facturas</EnlaceBoton>
            ) : (
              <Boton onClick={consulta.recargar}>Reintentar</Boton>
            )
          }
        />
      </>
    )
  }

  const moneda = factura.moneda
  // Sin documento adjunto nadie intentó leer nada: el hueco es un dato que no se
  // escribió, no una lectura fallida (PRD §8.1).
  const ausente = factura.archivo ? 'No legible' : 'Sin dato'
  const descuadre =
    factura.subtotal && factura.suma_lineas ? restar(factura.subtotal, factura.suma_lineas) : null

  return (
    <>
      <EnlaceVolver />
      <EncabezadoPagina
        titulo={factura.numero_original ? `Factura ${factura.numero_original}` : `Factura n.º ${factura.id}`}
        descripcion={PRESENTACION_ESTADO_FACTURA[factura.estado].explicacion}
        icono={<FileText strokeWidth={1.75} />}
        acciones={
          <div className={estilos.acciones}>
            <InsigniaEstadoFactura estado={factura.estado} />
            <EnlaceBoton to={`/entradas/${factura.entrada_id}`}>Ver la entrada</EnlaceBoton>
          </div>
        }
      />

      <div className={estilos.columnas}>
        <div className={estilos.documento}>
          {factura.archivo ? (
            <VisorDocumento
              archivo={factura.archivo}
              url={urlDocumentoFactura(factura.id)}
              urlDescarga={urlDocumentoFactura(factura.id, true)}
            />
          ) : (
            <Tarjeta titulo="Documento">
              <p className={estilos.sinDocumento}>
                <Paperclip aria-hidden="true" size={16} />
                Esta factura no tiene ningún documento adjunto. Se registró escribiendo sus datos a
                mano.
              </p>
            </Tarjeta>
          )}
        </div>

        <div className={estilos.datos}>
          <Tarjeta titulo="Datos del documento">
            <dl className={estilos.reticula}>
              <DatoLeido rotulo="Proveedor" ancho="ancho">
                {factura.proveedor ? (
                  <Link
                    to={`/proveedores?busqueda=${encodeURIComponent(factura.proveedor.nombre_comercial)}`}
                  >
                    {factura.proveedor.nombre_comercial}
                  </Link>
                ) : null}
              </DatoLeido>
              <DatoLeido rotulo="N.º de factura" ausente={ausente} nota={factura.numero_normalizado ? `Normalizado: ${factura.numero_normalizado}` : null}>
                {factura.numero_original}
              </DatoLeido>
              <DatoLeido rotulo="Fecha" ausente={ausente}>
                {factura.fecha ? formatearFechaSola(factura.fecha) : null}
              </DatoLeido>
              <DatoLeido rotulo="Moneda" ausente={ausente}>{moneda}</DatoLeido>
            </dl>

            <dl className={estilos.totales}>
              <DatoLeido rotulo="Subtotal" ausente={ausente}>
                {factura.subtotal ? formatearImporte(factura.subtotal, moneda) : null}
              </DatoLeido>
              <DatoLeido rotulo="Descuento" ausente={ausente}>
                {factura.descuento ? formatearImporte(factura.descuento, moneda) : null}
              </DatoLeido>
              <DatoLeido rotulo="Impuesto" ausente={ausente}>
                {factura.impuesto ? formatearImporte(factura.impuesto, moneda) : null}
              </DatoLeido>
              <DatoLeido rotulo="Total" ausente={ausente}>
                {factura.total ? formatearImporte(factura.total, moneda) : null}
              </DatoLeido>
              <DatoLeido rotulo="Suma de las líneas incluidas" ausente={ausente}>
                {factura.suma_lineas ? formatearImporte(factura.suma_lineas, moneda) : null}
              </DatoLeido>
              {descuadre !== null && (
                <DatoLeido rotulo="Subtotal menos líneas">
                  <span className={descuadre === '0' ? estilos.cuadra : estilos.descuadra}>
                    {formatearImporte(descuadre, moneda)}
                  </span>
                </DatoLeido>
              )}
            </dl>

            {factura.motivo && (
              <p className={estilos.motivo}>
                <span className={estilos.rotuloMotivo}>Motivo</span>
                {factura.motivo}
              </p>
            )}

            <p className={estilos.procedencia}>
              {factura.origen_entrada === 'IA'
                ? 'Los datos se leyeron de este documento con IA y se confirmaron a mano.'
                : 'Los datos se escribieron a mano.'}
              {factura.fecha_confirmacion
                ? ` Confirmada el ${formatearFechaHora(factura.fecha_confirmacion)}.`
                : ''}
            </p>
          </Tarjeta>
        </div>
      </div>

      <section className={estilos.lineas}>
        <Tarjeta
          titulo="Productos de la factura"
          descripcion="Lo que dice el documento y lo que entró de verdad al inventario."
          sinRelleno
        >
          <TablaLineasFactura lineas={factura.lineas} moneda={moneda} />
        </Tarjeta>
      </section>
    </>
  )
}

/** Las líneas del documento, con lo que cada una movió (RF-37). */
function TablaLineasFactura({ lineas, moneda }: { lineas: LineaFactura[]; moneda: string | null }) {
  const columnas: ColumnaTabla<LineaFactura>[] = [
    {
      clave: 'orden',
      encabezado: 'N.º',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (linea) => linea.orden,
    },
    {
      clave: 'producto',
      encabezado: 'Producto',
      celda: (linea) => (
        <div className={estilos.concepto}>
          {linea.producto ? (
            <Link className={estilos.enlaceProducto} to={`/productos/${linea.producto.id}`}>
              {linea.producto.codigo_interno} · {linea.producto.nombre}
            </Link>
          ) : (
            <span className={estilos.sinProducto}>Sin producto asociado</span>
          )}
          <span className={estilos.descripcion}>
            {linea.descripcion ?? 'Sin descripción en la factura'}
            {linea.codigo ? ` · código ${linea.codigo}` : ''}
          </span>
          {!linea.incluido && (
            <Insignia tono="neutro">Excluida: no movió existencias ni costos</Insignia>
          )}
        </div>
      ),
    },
    {
      clave: 'cantidad',
      encabezado: 'Cantidad en la factura',
      alineacion: 'fin',
      celda: (linea) => (
        <ValorLeido>
          {linea.cantidad
            ? linea.unidad
              ? conUnidad(linea.cantidad, linea.unidad)
              : formatearCantidad(linea.cantidad)
            : null}
        </ValorLeido>
      ),
    },
    {
      clave: 'base',
      encabezado: 'Entró al inventario',
      alineacion: 'fin',
      celda: (linea) =>
        linea.cantidad_base ? (
          <span className={estilos.cifraFuerte}>
            {linea.producto
              ? conUnidad(linea.cantidad_base, linea.producto.unidad_base.abreviatura)
              : formatearCantidad(linea.cantidad_base)}
          </span>
        ) : (
          <span className={estilos.sinDato}>Nada</span>
        ),
    },
    {
      clave: 'costo',
      encabezado: 'Costo unitario',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (linea) => (
        <ValorLeido>
          {linea.costo_unitario ? formatearImporte(linea.costo_unitario, moneda) : null}
        </ValorLeido>
      ),
    },
    {
      clave: 'neto',
      encabezado: 'Costo neto por unidad base',
      alineacion: 'fin',
      celda: (linea) =>
        linea.costo_neto ? (
          <span className={estilos.cifraFuerte}>{formatearImporte(linea.costo_neto, moneda)}</span>
        ) : (
          <span className={estilos.sinDato}>No se registró</span>
        ),
    },
    {
      clave: 'tipo',
      encabezado: 'Clasificación',
      prioridad: 'secundaria',
      celda: (linea) =>
        linea.tipo_costo ? (
          PRESENTACION_TIPO_COSTO[linea.tipo_costo]
        ) : (
          <span className={estilos.sinDato}>Sin clasificar</span>
        ),
    },
    {
      clave: 'importe',
      encabezado: 'Importe',
      alineacion: 'fin',
      celda: (linea) => (
        <ValorLeido>{linea.importe ? formatearImporte(linea.importe, moneda) : null}</ValorLeido>
      ),
    },
  ]

  return (
    <Tabla
      titulo="Productos de la factura"
      tituloVisible={false}
      columnas={columnas}
      filas={lineas}
      claveFila={(linea) => linea.id}
      filaAtenuada={(linea) => !linea.incluido}
      vacio={{
        titulo: 'Esta factura no tiene líneas',
        descripcion: 'El documento se registró sin detalle de productos.',
      }}
    />
  )
}

/** Vuelve al listado tal como se dejó (filtros, orden y página) si se llegó desde él. */
function EnlaceVolver() {
  const { state } = useLocation()
  const desde = (state as { desdeListado?: unknown } | null)?.desdeListado
  const consulta = typeof desde === 'string' && desde.startsWith('?') ? desde : ''
  return (
    <Link to={`/facturas${consulta}`} className={estilos.volver}>
      <ChevronLeft aria-hidden="true" size={16} />
      Facturas
    </Link>
  )
}
