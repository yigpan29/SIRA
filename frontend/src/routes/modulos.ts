import {
  ChartColumn,
  FileText,
  LayoutDashboard,
  Package,
  PackagePlus,
  ScrollText,
  Truck,
  type LucideIcon,
} from 'lucide-react'

/**
 * Módulos del menú lateral (PRD §11), en el orden del PRD. Única fuente de verdad
 * para el menú, las rutas y el título del documento.
 */
export interface Modulo {
  ruta: string
  titulo: string
  /** Una línea bajo el título de la página. */
  descripcion: string
  /** Qué podrá hacerse en el módulo; se muestra mientras no está implementado. */
  proposito: string
  icono: LucideIcon
}

export const MODULOS: readonly Modulo[] = [
  {
    ruta: '/dashboard',
    titulo: 'Dashboard',
    descripcion: 'Existencias, facturas y variaciones de costo de un vistazo.',
    proposito:
      'Aquí verás los productos activos, los proveedores, las facturas confirmadas y los productos agotados o por reabastecer.',
    icono: LayoutDashboard,
  },
  {
    ruta: '/productos',
    titulo: 'Productos',
    descripcion: 'Catálogo, existencias y puntos de reorden.',
    proposito:
      'Aquí podrás registrar productos, ajustar sus existencias y configurar el punto de reorden de cada uno.',
    icono: Package,
  },
  {
    ruta: '/proveedores',
    titulo: 'Proveedores',
    descripcion: 'Datos comerciales, de contacto e identificación fiscal.',
    proposito: 'Aquí podrás registrar proveedores, buscarlos por nombre o RUC y desactivarlos.',
    icono: Truck,
  },
  {
    ruta: '/entradas',
    titulo: 'Entradas de inventario',
    descripcion: 'Facturas en revisión y entradas manuales.',
    proposito:
      'Aquí podrás cargar una factura, revisar los datos extraídos y confirmar la entrada de mercancía.',
    icono: PackagePlus,
  },
  {
    ruta: '/facturas',
    titulo: 'Facturas',
    descripcion: 'Documentos registrados y sus archivos originales.',
    proposito:
      'Aquí podrás buscar facturas por número, proveedor, producto o fecha y descargar el documento original.',
    icono: FileText,
  },
  {
    ruta: '/reportes',
    titulo: 'Reportes',
    descripcion: 'Inventario, entradas de inventario, facturas y variaciones de costos.',
    proposito: 'Aquí podrás consultar y filtrar los reportes de inventario, entradas, facturas y variaciones de costos.',
    icono: ChartColumn,
  },
  {
    ruta: '/auditoria',
    titulo: 'Auditoría',
    descripcion: 'Registro de las operaciones sobre inventario y costos.',
    proposito: 'Aquí podrás consultar quién hizo cada operación, cuándo y qué valores cambió.',
    icono: ScrollText,
  },
]

export const RUTA_INICIO = MODULOS[0].ruta

/** Datos de un módulo por su ruta (para que cada página use el mismo título, descripción e icono del menú). */
export function moduloDe(ruta: string): Modulo {
  const modulo = MODULOS.find((m) => m.ruta === ruta)
  if (!modulo) throw new Error(`Módulo desconocido: ${ruta}`)
  return modulo
}
