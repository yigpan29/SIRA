import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CircleCheck, FileText, PackageX, ShieldCheck, TriangleAlert, Truck } from 'lucide-react'
import { consultarDashboard } from '../../api/panel'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EstadoVacio } from '../../components/ui/EstadoVacio'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { formatearImporte } from '../../lib/cantidades'
import { formatearFechaHora, formatearFechaSola } from '../../lib/fechas'
import { moduloDe } from '../../routes/modulos'
import { useAlertas } from '../alertas/contextoAlertas'
import { InsigniaPromocion, InsigniaVariacion } from '../entradas/InsigniasEntrada'
import { textoDiferencia } from '../entradas/presentacionCosto'
import { BarrasReorden } from './BarrasReorden'
import { CintaDistribucion } from './CintaDistribucion'
import estilos from './PaginaDashboard.module.css'

const MODULO = moduloDe('/dashboard')

/**
 * Dashboard (RF-03 a RF-08).
 *
 * El orden de la pantalla es el de la urgencia, no el del PRD: **primero lo que hay que
 * atender hoy** —los productos por debajo de su punto de reorden, con su barra y su
 * cifra—, después el recuento del catálogo, y al final lo que pasó últimamente. Una
 * persona que entra por la mañana no viene a leer totales: viene a ver qué falta.
 *
 * Por eso no hay una fila de tarjetas de indicadores arriba. Las cifras generales van en
 * una **hoja de recuento** a la derecha, un renglón por cifra, y cada renglón abre su
 * módulo con el filtro ya aplicado. Es la misma decisión que se tomó en la ficha del
 * producto, donde el recuadro de cuatro tarjetas se sustituyó por la ficha de kárdex
 * (specs/interfaz.md).
 *
 * Todo viene de una sola consulta (`GET /dashboard`), así que los indicadores, el gráfico
 * y las listas corresponden al mismo instante de la base de datos. Ninguna cifra se
 * calcula aquí y ningún estado se deduce comparando existencias con el umbral (RN-25).
 */
export function PaginaDashboard() {
  useTituloDocumento(MODULO.titulo)
  const { recargar: recargarAlertas } = useAlertas()
  const consulta = useConsulta((senal) => consultarDashboard(senal), [])
  const datos = consulta.datos

  const recargar = () => {
    consulta.recargar()
    // La campana mira las mismas alertas: se actualizan juntas.
    recargarAlertas()
  }

  if (consulta.cargando && !datos) {
    return (
      <>
        <Encabezado alRecargar={recargar} />
        <IndicadorCarga />
      </>
    )
  }

  if (consulta.error || !datos) {
    return (
      <>
        <Encabezado alRecargar={recargar} />
        <Alerta
          tono="error"
          titulo={consulta.error ?? 'No se pudo cargar el dashboard.'}
          accion={<Boton onClick={recargar}>Reintentar</Boton>}
        />
      </>
    )
  }

  const { indicadores, atencion, total_alertas: totalAlertas, criticas, advertencias } = datos
  const catalogoVacio = indicadores.productos_activos === 0 && indicadores.productos_inactivos === 0

  return (
    <>
      <Encabezado alRecargar={recargar} />

      {catalogoVacio ? (
        <Tarjeta>
          <EstadoVacio
            icono={<MODULO.icono size={24} strokeWidth={1.75} />}
            titulo="Todavía no hay nada que mostrar"
            descripcion="Los indicadores, los gráficos y las alertas se calculan con los productos y las facturas registradas. Empieza por dar de alta el catálogo."
            accion={
              <Link to="/productos" className={estilos.accionVacio}>
                Ir a Productos
              </Link>
            }
          />
        </Tarjeta>
      ) : (
        <div className={estilos.tablero}>
          <Tarjeta
            titulo="Reabastecimiento"
            descripcion={
              totalAlertas === 0
                ? 'Ningún producto está agotado ni por debajo de su punto de reorden.'
                : 'Existencias frente al punto de reorden. La línea de puntos es el umbral de cada producto.'
            }
            acciones={
              totalAlertas > 0 && (
                <div className={estilos.contadores}>
                  {criticas > 0 && (
                    <Link to="/productos?existencias=AGOTADO" className={estilos.contadorCritico}>
                      <PackageX aria-hidden="true" size={14} />
                      {criticas} {criticas === 1 ? 'agotado' : 'agotados'}
                    </Link>
                  )}
                  {advertencias > 0 && (
                    <Link
                      to="/productos?existencias=REABASTECER"
                      className={estilos.contadorAdvertencia}
                    >
                      <TriangleAlert aria-hidden="true" size={14} />
                      {advertencias} por reabastecer
                    </Link>
                  )}
                </div>
              )
            }
            pie={
              totalAlertas > atencion.length && (
                <Link to="/productos?orden=estado" className={estilos.enlacePie}>
                  Ver los {totalAlertas} productos que requieren atención
                </Link>
              )
            }
          >
            {atencion.length === 0 ? (
              <div className={estilos.conforme}>
                <CircleCheck aria-hidden="true" size={20} />
                <p>
                  Todas las existencias están por encima de su punto de reorden. Las alertas
                  aparecen aquí y en la campana en cuanto un movimiento las haga bajar.
                </p>
              </div>
            ) : (
              <BarrasReorden atencion={atencion} />
            )}
          </Tarjeta>

          <Tarjeta titulo="Recuento del inventario" descripcion="Cada renglón abre su módulo con el filtro aplicado.">
            <ul className={estilos.recuento}>
              <Renglon
                etiqueta="Productos activos"
                valor={indicadores.productos_activos}
                destino="/productos"
                icono={<ShieldCheck />}
              />
              <Renglon
                etiqueta="Disponibles"
                valor={indicadores.productos_disponibles}
                destino="/productos?existencias=DISPONIBLE"
                tono="exito"
                sangrado
              />
              <Renglon
                etiqueta="Por reabastecer"
                valor={indicadores.productos_por_reabastecer}
                destino="/productos?existencias=REABASTECER"
                tono="advertencia"
                sangrado
              />
              <Renglon
                etiqueta="Agotados"
                valor={indicadores.productos_agotados}
                destino="/productos?existencias=AGOTADO"
                tono="critico"
                sangrado
              />
              <Renglon
                etiqueta="Proveedores activos"
                valor={indicadores.proveedores_activos}
                destino="/proveedores"
                icono={<Truck />}
              />
              <Renglon
                etiqueta="Facturas registradas"
                valor={indicadores.facturas_registradas}
                destino="/facturas"
                icono={<FileText />}
              />
            </ul>
          </Tarjeta>

          <Tarjeta
            titulo="Distribución por estado"
            descripcion="Productos activos; cada uno cuenta en un solo estado."
          >
            <CintaDistribucion distribucion={datos.distribucion} />
          </Tarjeta>

          <Tarjeta
            titulo="Facturas recientes"
            acciones={
              datos.facturas_recientes.length > 0 && (
                <Link to="/facturas" className={estilos.enlaceCabecera}>
                  Ver todas
                </Link>
              )
            }
          >
            {datos.facturas_recientes.length === 0 ? (
              <p className={estilos.sinDatos}>
                Una factura se registra al confirmar su entrada de mercancía. Empieza en{' '}
                <Link to="/entradas">Entradas de inventario</Link>.
              </p>
            ) : (
              <ul className={estilos.registros}>
                {datos.facturas_recientes.map((factura) => (
                  <li key={factura.id}>
                    <Link to={`/facturas/${factura.id}`} className={estilos.registro}>
                      <span className={estilos.principal}>
                        {factura.numero_original ?? `Factura n.º ${factura.id}`}
                      </span>
                      <span className={estilos.secundario}>
                        {factura.proveedor?.nombre_comercial ?? 'Sin proveedor'}
                        {factura.fecha && ` · ${formatearFechaSola(factura.fecha)}`}
                      </span>
                      <span className={estilos.importe}>
                        {factura.total ? (
                          formatearImporte(factura.total)
                        ) : (
                          <span className={estilos.tenue}>No legible</span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          <Tarjeta
            titulo="Variaciones de costo recientes"
            acciones={
              datos.variaciones_recientes.length > 0 && (
                <Link to="/reportes?tipo=variaciones" className={estilos.enlaceCabecera}>
                  Ver el reporte
                </Link>
              )
            }
          >
            {datos.variaciones_recientes.length === 0 ? (
              <p className={estilos.sinDatos}>
                El costo habitual de un producto se establece con la primera compra normal
                confirmada. A partir de ahí, cada compra que lo cambie aparece aquí.
              </p>
            ) : (
              <ul className={estilos.registros}>
                {datos.variaciones_recientes.map((costo) => {
                  const diferencia = textoDiferencia(costo.variacion)
                  return (
                    <li key={costo.id}>
                      <Link
                        to={costo.producto ? `/productos/${costo.producto.id}` : '/reportes?tipo=variaciones'}
                        className={estilos.registro}
                      >
                        <span className={estilos.principal}>
                          {costo.producto?.nombre ?? 'Producto no disponible'}
                        </span>
                        <span className={estilos.secundario}>
                          {formatearFechaHora(costo.fecha)}
                          {costo.proveedor && ` · ${costo.proveedor.nombre_comercial}`}
                        </span>
                        <span className={estilos.variacion}>
                          <span className={estilos.costoNuevo}>
                            {formatearImporte(costo.variacion.costo_nuevo)}
                          </span>
                          {costo.tipo === 'PROMOCIONAL' ? (
                            <InsigniaPromocion />
                          ) : (
                            <span className={estilos.cambio}>
                              {diferencia && (
                                <span
                                  className={
                                    costo.variacion.sentido === 'AUMENTO' ? estilos.sube : estilos.baja
                                  }
                                >
                                  {diferencia}
                                </span>
                              )}
                              <InsigniaVariacion variacion={costo.variacion} />
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Tarjeta>
        </div>
      )}
    </>
  )
}

function Encabezado({ alRecargar }: { alRecargar: () => void }) {
  return (
    <EncabezadoPagina
      titulo={MODULO.titulo}
      descripcion={MODULO.descripcion}
      icono={<MODULO.icono strokeWidth={1.75} />}
      acciones={
        <Boton variante="secundario" onClick={alRecargar}>
          Actualizar
        </Boton>
      }
    />
  )
}

interface PropsRenglon {
  etiqueta: string
  valor: number
  destino: string
  icono?: ReactNode
  tono?: 'exito' | 'advertencia' | 'critico'
  /** Desglose de la cifra anterior: se escribe un paso adentro, como en una hoja de recuento. */
  sangrado?: boolean
}

/**
 * Un renglón de la hoja de recuento: la cifra, su nombre y el enlace a su módulo con el
 * filtro ya aplicado, que es lo que se quiere hacer después de leerla (RF-03).
 */
function Renglon({ etiqueta, valor, destino, icono, tono, sangrado = false }: PropsRenglon) {
  return (
    <li>
      <Link
        to={destino}
        className={estilos.renglon}
        data-tono={tono}
        data-sangrado={sangrado || undefined}
      >
        {icono && (
          <span className={estilos.iconoRenglon} aria-hidden="true">
            {icono}
          </span>
        )}
        <span className={estilos.etiquetaRenglon}>{etiqueta}</span>
        <span className={estilos.valorRenglon}>{valor}</span>
      </Link>
    </li>
  )
}
