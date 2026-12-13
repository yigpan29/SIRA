import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { ChevronLeft, ClipboardCheck, PackageMinus, Pencil, Power, RotateCcw, SearchX } from 'lucide-react'
import { actualizarProducto, consultarProducto, listarMovimientos } from '../../api/inventario'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { DialogoConfirmacion } from '../../components/ui/DialogoConfirmacion'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EnlaceBoton } from '../../components/ui/EnlaceBoton'
import { EstadoVacio } from '../../components/ui/EstadoVacio'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Paginacion } from '../../components/ui/Paginacion'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { conUnidad, formatearCantidad, formatearImporte } from '../../lib/cantidades'
import { formatearFecha, formatearFechaHora } from '../../lib/fechas'
import type { Movimiento, ProductoDetalle, ResultadoMovimiento, TipoMovimiento } from '../../types/inventario'
import { avisoCambioEstado } from '../alertas/avisoCambioEstado'
import { useAlertas } from '../alertas/contextoAlertas'
import { DialogoMovimiento, type TipoOperacion } from './DialogoMovimiento'
import { HistorialCostos } from './HistorialCostos'
import { FormularioProducto } from './FormularioProducto'
import { InsigniaActivo, InsigniaExistencias } from './InsigniaEstado'
import { PRESENTACION_ESTADO } from './presentacionEstado'
import { useCatalogosProducto } from './useCatalogosProducto'
import estilos from './PaginaDetalleProducto.module.css'

const NOMBRES_MOVIMIENTO: Record<TipoMovimiento, string> = {
  INICIAL: 'Existencias iniciales',
  ENTRADA: 'Entrada',
  SALIDA: 'Salida manual',
  AJUSTE: 'Ajuste por conteo',
  REVERSION: 'Reversión',
}

/**
 * Ficha de un producto (RF-09, RF-11, RF-13 a RF-15): existencias y estado calculados por el
 * backend, datos, códigos de proveedor y el libro mayor de movimientos. Desde aquí se
 * registran salidas y ajustes, se edita y se desactiva o reactiva.
 */
export function PaginaDetalleProducto() {
  const { id } = useParams()
  const productoId = Number(id)
  const idValido = Number.isInteger(productoId) && productoId > 0
  const { avisar } = useAvisos()
  const { recargar: recargarAlertas } = useAlertas()

  const producto = useConsulta(
    (senal) => (idValido ? consultarProducto(productoId, senal) : Promise.reject(new Error('El producto no existe.'))),
    [productoId],
  )
  const [paginaMovimientos, setPaginaMovimientos] = useState(1)
  const movimientos = useConsulta(
    (senal) => (idValido ? listarMovimientos(productoId, paginaMovimientos, senal) : Promise.resolve(null)),
    [productoId, paginaMovimientos],
  )

  const [edicionAbierta, setEdicionAbierta] = useState(false)
  const [operacion, setOperacion] = useState<TipoOperacion | null>(null)
  const [confirmarEstado, setConfirmarEstado] = useState(false)
  const catalogos = useCatalogosProducto(edicionAbierta)

  // Al pasar de un producto a otro, no se muestran los datos del anterior mientras carga.
  const datos = producto.datos?.id === productoId ? producto.datos : null
  useTituloDocumento(datos ? datos.nombre : 'Producto')

  if (!datos) {
    if (producto.cargando || (producto.datos && !producto.error)) return <IndicadorCarga />
    const noExiste = !idValido || producto.estadoError === 404
    return (
      <>
        <EnlaceVolver />
        <Tarjeta>
          {noExiste ? (
            <EstadoVacio
              icono={<SearchX size={24} strokeWidth={1.75} />}
              titulo="Este producto no existe"
              descripcion="Puede que el enlace esté incompleto. Búscalo en el catálogo de productos."
              accion={<EnlaceBoton to="/productos">Ir a productos</EnlaceBoton>}
            />
          ) : (
            <Alerta
              tono="error"
              titulo={producto.error ?? 'No se pudo cargar el producto.'}
              accion={<Boton onClick={producto.recargar}>Reintentar</Boton>}
            />
          )}
        </Tarjeta>
      </>
    )
  }

  const unidad = datos.unidad_base.abreviatura

  const alRegistrarMovimiento = (resultado: ResultadoMovimiento) => {
    setOperacion(null)
    avisar({
      tono: 'exito',
      mensaje: resultado.tipo === 'SALIDA' ? 'Salida registrada' : 'Ajuste registrado',
      detalle: `Existencias: ${conUnidad(resultado.existencias_posterior, unidad)}. Estado: ${PRESENTACION_ESTADO[resultado.estado_existencias].texto.toLowerCase()}.`,
    })
    const cambio = avisoCambioEstado(
      datos.nombre,
      resultado.estado_anterior,
      resultado.estado_existencias,
    )
    if (cambio) avisar(cambio)
    recargarAlertas()
    producto.recargar()
    setPaginaMovimientos(1)
    movimientos.recargar()
  }

  const alEditar = (actualizado: ProductoDetalle) => {
    setEdicionAbierta(false)
    avisar({ tono: 'exito', mensaje: 'Cambios guardados', detalle: actualizado.nombre })
    producto.recargar()
  }

  const cambiarEstado = async () => {
    const activar = !datos.activo
    await actualizarProducto(datos.id, { activo: activar })
    setConfirmarEstado(false)
    avisar({ tono: 'exito', mensaje: activar ? 'Producto reactivado' : 'Producto desactivado', detalle: datos.nombre })
    producto.recargar()
  }

  const columnasMovimientos: ColumnaTabla<Movimiento>[] = [
    { clave: 'fecha', encabezado: 'Fecha', celda: (m) => <span className={estilos.fecha}>{formatearFechaHora(m.fecha)}</span> },
    { clave: 'tipo', encabezado: 'Movimiento', celda: (m) => NOMBRES_MOVIMIENTO[m.tipo] },
    {
      clave: 'cantidad',
      encabezado: `Cantidad (${unidad})`,
      alineacion: 'fin',
      celda: (m) => (
        <span className={m.cantidad.startsWith('-') ? estilos.debe : estilos.haber}>
          {formatearCantidad(m.cantidad, { conSigno: true })}
        </span>
      ),
    },
    {
      clave: 'saldo',
      encabezado: `Saldo (${unidad})`,
      alineacion: 'fin',
      celda: (m) => <span className={estilos.saldo}>{formatearCantidad(m.existencias_posterior)}</span>,
    },
    { clave: 'motivo', encabezado: 'Motivo', celda: (m) => m.motivo ?? <span className={estilos.tenue}>Sin motivo</span> },
  ]

  return (
    <>
      <EnlaceVolver />
      <EncabezadoPagina
        titulo={datos.nombre}
        descripcion={`Código interno ${datos.codigo_interno}`}
        acciones={
          <>
            {datos.activo && (
              <>
                <Boton
                  variante="primario"
                  icono={<PackageMinus aria-hidden="true" size={16} />}
                  onClick={() => setOperacion('SALIDA')}
                >
                  Registrar salida
                </Boton>
                <Boton icono={<ClipboardCheck aria-hidden="true" size={16} />} onClick={() => setOperacion('AJUSTE')}>
                  Ajustar por conteo
                </Boton>
              </>
            )}
            <Boton icono={<Pencil aria-hidden="true" size={16} />} onClick={() => setEdicionAbierta(true)}>
              Editar
            </Boton>
            {/* Desactivar es ocasional: no compite en color con las operaciones diarias; el
                diálogo de confirmación es el que advierte en rojo. */}
            <Boton
              variante={datos.activo ? 'secundario' : 'primario'}
              icono={datos.activo ? <Power aria-hidden="true" size={16} /> : <RotateCcw aria-hidden="true" size={16} />}
              onClick={() => setConfirmarEstado(true)}
            >
              {datos.activo ? 'Desactivar' : 'Reactivar'}
            </Boton>
          </>
        }
      />

      {!datos.activo && (
        <div className={estilos.aviso}>
          <Alerta tono="info" titulo="Producto desactivado">
            Su historial se conserva. Reactívalo para registrar salidas o ajustes y para que vuelva a contar en las alertas.
          </Alerta>
        </div>
      )}

      <div className={estilos.ficha}>
        {/* Ficha de kárdex: el saldo del producto como cifra principal, con su unidad y su umbral. */}
        <section className={estilos.existencias} aria-labelledby="titulo-existencias">
          <h2 id="titulo-existencias" className={estilos.rotulo}>
            Existencias
          </h2>
          <p className={estilos.cifra}>
            {formatearCantidad(datos.existencias)}
            <span className={estilos.unidad}>{datos.unidad_base.nombre.toLowerCase()}</span>
          </p>
          <InsigniaExistencias estado={datos.estado_existencias} />
          <dl className={estilos.umbral}>
            <div>
              <dt>Punto de reorden</dt>
              <dd>{conUnidad(datos.punto_reorden, unidad)}</dd>
            </div>
            <div>
              <dt>Costo habitual</dt>
              <dd>{datos.costo_habitual ? formatearImporte(datos.costo_habitual) : 'Pendiente de la primera compra normal'}</dd>
            </div>
          </dl>
        </section>

        <Tarjeta titulo="Datos del producto">
          <dl className={estilos.datos}>
            <div>
              <dt>Código interno</dt>
              <dd>{datos.codigo_interno}</dd>
            </div>
            <div>
              <dt>Categoría</dt>
              <dd>{datos.categoria ? datos.categoria.nombre : 'Sin categoría'}</dd>
            </div>
            <div>
              <dt>Medida base</dt>
              <dd>
                {datos.unidad_base.nombre} ({unidad})
              </dd>
            </div>
            <div>
              <dt>Estado del registro</dt>
              <dd>
                <InsigniaActivo activo={datos.activo} />
              </dd>
            </div>
            <div className={estilos.ancho}>
              <dt>Descripción</dt>
              <dd>{datos.descripcion ?? 'Sin descripción'}</dd>
            </div>
            <div>
              <dt>Registrado</dt>
              <dd>{formatearFecha(datos.creado_en)}</dd>
            </div>
            <div>
              <dt>Última modificación</dt>
              <dd>{formatearFechaHora(datos.actualizado_en)}</dd>
            </div>
          </dl>
        </Tarjeta>
      </div>

      <div className={estilos.seccion}>
        <Tarjeta titulo="Códigos de proveedor" descripcion="Cómo identifica cada proveedor este producto en sus facturas." sinRelleno>
          {datos.codigos_proveedor.length === 0 ? (
            <p className={estilos.vacio}>Sin códigos de proveedor. Agrégalos desde «Editar».</p>
          ) : (
            <ul className={estilos.codigos}>
              {datos.codigos_proveedor.map((c) => (
                <li key={`${c.proveedor.id}-${c.codigo}`}>
                  <span className={estilos.proveedor}>
                    {c.proveedor.nombre_comercial}
                    {!c.proveedor.activo && <span className={estilos.tenue}> (inactivo)</span>}
                  </span>
                  <span className={estilos.codigo}>{c.codigo}</span>
                  <span className={estilos.tenue}>
                    {c.factor_conversion
                      ? `1 medida del proveedor = ${conUnidad(c.factor_conversion, unidad)}`
                      : 'Sin unidades por medida registradas'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>

      <div className={estilos.seccion}>
        {/* `key`: al pasar de un producto a otro los filtros del historial vuelven a cero;
            el proveedor elegido para uno no tiene por qué existir en el siguiente. */}
        <HistorialCostos key={datos.id} productoId={datos.id} unidadBase={unidad} />
      </div>

      <div className={estilos.seccion}>
        <Tabla
          titulo="Movimientos de inventario"
          columnas={columnasMovimientos}
          filas={movimientos.datos?.elementos ?? []}
          claveFila={(m) => m.id}
          cargando={movimientos.cargando && !movimientos.datos}
          error={movimientos.error}
          alReintentar={movimientos.recargar}
          vacio={{
            titulo: 'Sin movimientos',
            descripcion: 'Este producto se registró sin existencias iniciales. Las salidas, ajustes y entradas aparecerán aquí.',
          }}
          pie={
            movimientos.datos && (
              <Paginacion
                pagina={movimientos.datos.pagina}
                totalPaginas={movimientos.datos.total_paginas}
                total={movimientos.datos.total}
                porPagina={movimientos.datos.por_pagina}
                nombres={{ singular: 'movimiento', plural: 'movimientos' }}
                alCambiar={setPaginaMovimientos}
              />
            )
          }
        />
      </div>

      {operacion && (
        <DialogoMovimiento
          abierto
          tipo={operacion}
          producto={datos}
          alCerrar={() => setOperacion(null)}
          alRegistrar={alRegistrarMovimiento}
        />
      )}
      <FormularioProducto
        abierto={edicionAbierta}
        producto={datos}
        catalogos={catalogos.datos}
        errorCatalogos={catalogos.error}
        alReintentarCatalogos={catalogos.recargar}
        alCerrar={() => setEdicionAbierta(false)}
        alGuardar={alEditar}
      />
      <DialogoConfirmacion
        abierto={confirmarEstado}
        titulo={datos.activo ? 'Desactivar producto' : 'Reactivar producto'}
        descripcion={
          datos.activo ? (
            <>
              <strong>{datos.nombre}</strong> dejará de contar en las alertas y no admitirá salidas ni ajustes. Sus
              existencias ({conUnidad(datos.existencias, unidad)}), movimientos y códigos se conservan.
            </>
          ) : (
            <>
              <strong>{datos.nombre}</strong> volverá a estar disponible para movimientos y su estado de existencias se
              recalculará.
            </>
          )
        }
        textoConfirmar={datos.activo ? 'Desactivar producto' : 'Reactivar producto'}
        tono={datos.activo ? 'peligro' : 'normal'}
        alConfirmar={cambiarEstado}
        alCancelar={() => setConfirmarEstado(false)}
      />
    </>
  )
}

/** Vuelve al listado tal como se dejó (búsqueda, filtros, orden y página) si se llegó desde él. */
function EnlaceVolver() {
  const { state } = useLocation()
  const desde = (state as { desdeListado?: unknown } | null)?.desdeListado
  const consulta = typeof desde === 'string' && desde.startsWith('?') ? desde : ''
  return (
    <Link to={`/productos${consulta}`} className={estilos.volver}>
      <ChevronLeft aria-hidden="true" size={16} />
      Productos
    </Link>
  )
}
