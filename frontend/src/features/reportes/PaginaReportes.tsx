import { useSearchParams } from 'react-router'
import { ChartColumn, FileText, Package } from 'lucide-react'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { PestanasFiltro, type OpcionPestana } from '../../components/ui/PestanasFiltro'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { moduloDe } from '../../routes/modulos'
import { BotonExportar } from './BotonExportar'
import { ReporteFacturas } from './ReporteFacturas'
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

/** Los tres reportes del PRD §5.9, en el orden en que se consultan. */
const PESTANAS: readonly OpcionPestana<TipoReporte>[] = [
  { valor: 'inventario', etiqueta: 'Inventario y reorden', icono: <Package /> },
  { valor: 'facturas', etiqueta: 'Facturas registradas', icono: <FileText /> },
  { valor: 'variaciones', etiqueta: 'Variaciones de costo', icono: <ChartColumn /> },
]

const DESCRIPCION: Record<TipoReporte, string> = {
  inventario:
    'Existencias actuales, punto de reorden y estado de cada producto. El estado lo calcula la misma regla que el dashboard y la campana.',
  facturas:
    'Documentos registrados, con sus importes. Se consultan por proveedor, por producto y por período.',
  variaciones:
    'Compras confirmadas que cambiaron el costo: aumentos, disminuciones y promociones. Los costos están en la unidad base de cada producto y sin impuesto.',
}

/**
 * Reportes (RF-45 a RF-47).
 *
 * **Son tres y están en una sola pantalla**, en pestañas de archivador, porque son tres
 * vistas de los mismos registros y no tres módulos: el menú lateral tiene una entrada
 * «Reportes» (PRD §11). Cada pestaña trae sus propios filtros, los que el PRD §5.9 le
 * asigna, y los guarda en la URL para poder volver a ella o enviarla.
 *
 * Ninguno de los tres calcula nada por su cuenta: son las consultas de Productos, Facturas
 * y Costos con sus filtros, así que sus cifras son las de sus módulos por construcción
 * (CP-19). No hay reporte por proveedor ni por categoría: el proveedor y la categoría son
 * filtros (PRD §5.9).
 *
 * La exportación (RF-48) utiliza los mismos filtros aplicados, sin paginación.
 */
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
      {filtros.tipo === 'facturas' && <ReporteFacturas {...comunes} />}
      {filtros.tipo === 'variaciones' && <ReporteVariaciones {...comunes} />}
    </>
  )
}
