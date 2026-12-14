import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CircleCheck, FileText, PackageX, ShieldCheck, Truck, RefreshCw } from 'lucide-react'
import { consultarDashboard } from '../../api/panel'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EstadoVacio } from '../../components/ui/EstadoVacio'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { moduloDe } from '../../routes/modulos'
import { useAlertas } from '../alertas/contextoAlertas'
import { BarrasReorden } from './BarrasReorden'
import { CintaDistribucion } from './CintaDistribucion'
import { EjeVariaciones } from './EjeVariaciones'
import { FacturasRecientes } from './FacturasRecientes'
import { GraficoEntradas } from './GraficosActividad'
import { InversionProveedores } from './InversionProveedores'
import estilos from './PaginaDashboard.module.css'

const MODULO = moduloDe('/dashboard')

/** Dashboard visual; reglas y estados proceden del backend (RF-03 a RF-08). */
export function PaginaDashboard() {
  useTituloDocumento(MODULO.titulo)
  const { recargar: recargarAlertas } = useAlertas()
  const consulta = useConsulta((senal) => consultarDashboard(senal), [])
  const datos = consulta.datos
  const [version, cambiarVersion] = useState(0)
  const [ampliado, ampliar] = useState(false)

  const recargar = () => {
    consulta.recargar()
    cambiarVersion(v => v + 1)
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

  const { indicadores, agotados, total_alertas: totalAlertas, criticas } = datos
  const porReabastecer = datos.por_reabastecer
  const visibles = ampliado ? porReabastecer : porReabastecer.slice(0, 4)
  const mostrados = porReabastecer.length + agotados.length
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
          <Tarjeta titulo="Recuento del inventario">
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
              />
              <Renglon
                etiqueta="Por reabastecer"
                valor={indicadores.productos_por_reabastecer}
                destino="/productos?existencias=REABASTECER"
                tono="advertencia"
              />
              <Renglon
                etiqueta="Agotados"
                valor={indicadores.productos_agotados}
                destino="/productos?existencias=AGOTADO"
                tono="critico"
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

          <Tarjeta titulo="Distribución por estado">
            <CintaDistribucion distribucion={datos.distribucion} />
          </Tarjeta>

          <Tarjeta
            titulo="Reabastecimiento"
            acciones={
              criticas > 0 && (
                <Link to="/productos?existencias=AGOTADO" className={estilos.contadorCritico}>
                  <PackageX aria-hidden="true" size={14} />
                  {criticas} {criticas === 1 ? 'agotado' : 'agotados'}
                </Link>
              )
            }
            pie={
              totalAlertas > mostrados && (
                <Link to="/productos?orden=estado" className={estilos.enlacePie}>
                  Ver los {totalAlertas} productos que requieren atención
                </Link>
              )
            }
          >
            {totalAlertas === 0 ? (
              <div className={estilos.conforme}>
                <CircleCheck aria-hidden="true" size={20} />
                <p>Todas las existencias están por encima de su punto de reorden.</p>
              </div>
            ) : (
              <>
                {agotados.length > 0 && <Agotados agotados={agotados} />}
                {porReabastecer.length > 0 ? (
                  <>
                    <div className={estilos.leyendaReorden}>
                      <span><i /> Existencias</span>
                      <span><b /> Punto de reorden</span>
                    </div>
                    <BarrasReorden atencion={visibles} />
                    {porReabastecer.length > 4 && (
                      <button
                        className={estilos.ampliar}
                        aria-expanded={ampliado}
                        onClick={() => ampliar(v => !v)}
                      >
                        {ampliado ? 'Mostrar menos' : `Mostrar ${porReabastecer.length}`}
                      </button>
                    )}
                  </>
                ) : (
                  <p className={estilos.sinDatos}>
                    Ningún producto está por debajo de su punto de reorden sin haberse agotado.
                  </p>
                )}
              </>
            )}
          </Tarjeta>

          <GraficoEntradas version={version} />

          <Tarjeta
            titulo="Inversión por proveedor"
            acciones={
              datos.inversion_por_proveedor.length > 0 && (
                <Link to="/reportes?tipo=facturas" className={estilos.enlaceCabecera}>
                  Ver el reporte
                </Link>
              )
            }
          >
            {datos.inversion_por_proveedor.length === 0 ? (
              <p className={estilos.sinDatos}>
                Aquí aparece lo comprado a cada proveedor en cuanto se confirme una entrada con
                factura. Empieza en <Link to="/entradas">Entradas de inventario</Link>.
              </p>
            ) : (
              <InversionProveedores inversion={datos.inversion_por_proveedor} />
            )}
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
              <FacturasRecientes facturas={datos.facturas_recientes} />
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
                El costo habitual se establece con la primera compra normal confirmada. A partir
                de ahí, cada compra que lo cambie aparece aquí.
              </p>
            ) : (
              <EjeVariaciones variaciones={datos.variaciones_recientes} />
            )}
          </Tarjeta>
        </div>
      )}
    </>
  )
}

/**
 * Los agotados, enumerados en lugar de dibujados: su barra siempre mediría cero y, con
 * muchos, desplazaba del gráfico a los productos que sí tienen algo que mostrar (decisión
 * de la dirección del proyecto, 2026-12-13).
 */
function Agotados({ agotados }: { agotados: { producto_id: number; nombre: string }[] }) {
  return (
    <ul className={estilos.agotados} aria-label="Productos agotados">
      {agotados.map((alerta) => (
        <li key={alerta.producto_id}>
          <Link to={`/productos/${alerta.producto_id}`}>
            <PackageX aria-hidden="true" size={13} />
            {alerta.nombre}
          </Link>
        </li>
      ))}
    </ul>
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
          <RefreshCw size={15} aria-hidden="true" /> Actualizar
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
}

/**
 * Un renglón de la hoja de recuento: la cifra, su nombre y el enlace a su módulo con el
 * filtro ya aplicado, que es lo que se quiere hacer después de leerla (RF-03).
 */
function Renglon({ etiqueta, valor, destino, icono, tono }: PropsRenglon) {
  return (
    <li>
      <Link
        to={destino}
        className={estilos.renglon}
        data-tono={tono}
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
