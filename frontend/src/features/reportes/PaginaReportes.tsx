import { useSearchParams } from 'react-router'
import { ChartColumn, FileText, Package, PackagePlus } from 'lucide-react'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { PestanasFiltro, type OpcionPestana } from '../../components/ui/PestanasFiltro'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { moduloDe } from '../../routes/modulos'
import { BotonExportar } from './BotonExportar'
import { ReporteEntradas, ReporteFacturas } from './ReporteFacturas'
import { ReporteInventario } from './ReporteInventario'
import { ReporteVariaciones } from './ReporteVariaciones'
import {
  escribirFiltrosReportes,
  leerFiltrosReportes,
  limpiarFiltros,
  type FiltrosUrlReportes,
  type TipoReporte,
} from './filtrosReportes'
import estilos from './PaginaReportes.module.css'

const MODULO = moduloDe('/reportes')

/** Reportes independientes del inventario y sus registros. */
const PESTANAS: readonly OpcionPestana<TipoReporte>[] = [
  { valor: 'inventario', etiqueta: 'Inventario', icono: <Package /> },
  { valor: 'entradas', etiqueta: 'Entradas de inventario', icono: <PackagePlus /> },
  { valor: 'facturas', etiqueta: 'Facturas', icono: <FileText /> },
  { valor: 'variaciones', etiqueta: 'Variaciones de costos', icono: <ChartColumn /> },
]

const DESCRIPCION: Record<TipoReporte, string> = {
  entradas: 'Todas las entradas manuales y por factura, con su origen, proveedor, fecha y estado.',
  inventario:
    'Existencias actuales, punto de reorden y estado de cada producto. El estado lo calcula la misma regla que el dashboard y la campana.',
  facturas:
    'Documentos registrados, con sus importes. Se consultan por proveedor, por producto y por período.',
  variaciones:
    'Compras confirmadas que cambiaron el costo: aumentos, disminuciones y promociones. Los costos están en la unidad base de cada producto y sin impuesto.',
}

export function PaginaReportes() {
  useTituloDocumento(MODULO.titulo)
  const [parametros, setParametros] = useSearchParams()
  const filtros = leerFiltrosReportes(parametros)

  // Cambiar un filtro vuelve a la primera página; cambiar de reporte no arrastra los
  // filtros del anterior, que allí no significarían lo mismo.
  const aplicar = (cambios: Partial<FiltrosUrlReportes>) =>
    setParametros(escribirFiltrosReportes({ ...filtros, pagina: 1, ...cambios }))
  const irA = (pagina: number) => setParametros(escribirFiltrosReportes({ ...filtros, pagina }))
  const limpiar = () => setParametros(escribirFiltrosReportes(limpiarFiltros(filtros)))
  const cambiarTipo = (tipo: TipoReporte) =>
    setParametros(escribirFiltrosReportes({ ...limpiarFiltros(filtros), tipo }))

  const comunes = { filtros, aplicar, irA, limpiar }

  return (
    <>
      <EncabezadoPagina
        titulo={MODULO.titulo}
        descripcion={MODULO.descripcion}
        icono={<MODULO.icono strokeWidth={1.75} />}
        acciones={<BotonExportar filtros={filtros} />}
      />

      <div className={estilos.selector}>
        <PestanasFiltro
          etiqueta="Reporte"
          opciones={PESTANAS}
          valor={filtros.tipo}
          alCambiar={cambiarTipo}
        />
      </div>

      <p className={estilos.descripcion}>{DESCRIPCION[filtros.tipo]}</p>

      {filtros.tipo === 'inventario' && <ReporteInventario {...comunes} />}
      {filtros.tipo === 'entradas' && <ReporteEntradas {...comunes} />}
      {filtros.tipo === 'facturas' && <ReporteFacturas {...comunes} />}
      {filtros.tipo === 'variaciones' && <ReporteVariaciones {...comunes} />}
    </>
  )
}
