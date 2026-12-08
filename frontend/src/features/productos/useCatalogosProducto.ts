import { listarCategorias, listarProveedores, listarUnidades } from '../../api/inventario'
import { useConsulta } from '../../hooks/useConsulta'
import type { Categoria, ProveedorBreve, UnidadMedida } from '../../types/inventario'

export interface CatalogosProducto {
  categorias: Categoria[]
  unidades: UnidadMedida[]
  proveedores: ProveedorBreve[]
}

/** Máximo que admite `GET /proveedores` por página. */
const PROVEEDORES_POR_PAGINA = 100

/**
 * Categorías, unidades y proveedores (activos e inactivos) para los filtros y el formulario
 * de productos. Los inactivos se muestran marcados: un producto puede seguir asociado a
 * ellos, pero no se eligen para asociaciones nuevas (RN-08).
 */
export function useCatalogosProducto(activa = true) {
  return useConsulta<CatalogosProducto | null>(
    async (senal) => {
      if (!activa) return null
      const [categorias, unidades, proveedores] = await Promise.all([
        listarCategorias(senal),
        listarUnidades(senal),
        listarProveedores({ por_pagina: PROVEEDORES_POR_PAGINA }, senal),
      ])
      return { categorias, unidades, proveedores: proveedores.elementos }
    },
    [activa],
  )
}

/** Opción de un selector: los registros inactivos llevan la marca en el texto, no solo en el color. */
export function etiquetaOpcion(nombre: string, activo: boolean): string {
  return activo ? nombre : `${nombre} (inactivo)`
}
