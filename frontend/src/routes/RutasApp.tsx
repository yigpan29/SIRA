import { lazy, Suspense, type ComponentType } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import { IndicadorCarga } from '../components/ui/IndicadorCarga'
import { LayoutAutenticacion } from '../components/layout/LayoutAutenticacion'
import { LayoutPrincipal } from '../components/layout/LayoutPrincipal'
import { ProveedorAlertas } from '../features/alertas/ProveedorAlertas'
import { PaginaAuditoria } from '../features/auditoria/PaginaAuditoria'
import { RUTA_INICIAR_SESION } from '../features/autenticacion/destinoTrasSesion'
import { PaginaInicioSesion } from '../features/autenticacion/PaginaInicioSesion'
import { RutaProtegida } from '../features/autenticacion/RutaProtegida'
import { PaginaDashboard } from '../features/dashboard/PaginaDashboard'
import { PaginaEntradas } from '../features/entradas/PaginaEntradas'
import { PaginaRevisionEntrada } from '../features/entradas/PaginaRevisionEntrada'
import { PaginaFactura } from '../features/facturas/PaginaFactura'
import { PaginaFacturas } from '../features/facturas/PaginaFacturas'
import { PaginaModulo } from '../features/modulos/PaginaModulo'
import { PaginaDetalleProducto } from '../features/productos/PaginaDetalleProducto'
import { PaginaProductos } from '../features/productos/PaginaProductos'
import { PaginaProveedores } from '../features/proveedores/PaginaProveedores'
import { PaginaReportes } from '../features/reportes/PaginaReportes'
import { PaginaNoEncontrada } from '../features/modulos/PaginaNoEncontrada'
import { MODULOS, RUTA_INICIO } from './modulos'

// Solo en desarrollo: Vite reemplaza import.meta.env.DEV por `false` en producción y el
// catálogo (con sus datos de demostración) queda fuera de la compilación.
const CatalogoComponentes = import.meta.env.DEV ? lazy(() => import('../features/desarrollo/CatalogoComponentes')) : null

/** Módulos ya implementados (issues 04 a 09); el resto muestra `PaginaModulo`. */
const PAGINAS_IMPLEMENTADAS: Record<string, ComponentType> = {
  '/dashboard': PaginaDashboard,
  '/productos': PaginaProductos,
  '/proveedores': PaginaProveedores,
  '/entradas': PaginaEntradas,
  '/facturas': PaginaFacturas,
  '/reportes': PaginaReportes,
  '/auditoria': PaginaAuditoria,
}

/**
 * Rutas de la aplicación, con dos layouts independientes:
 * - LayoutAutenticacion (ventana completa, sin menú ni barra superior): el inicio de sesión,
 *   única ruta pública.
 * - LayoutPrincipal (menú lateral, barra superior y campana): todo lo demás, solo con sesión
 *   (issue 03, RF-01), incluidos el catálogo de desarrollo y la página no encontrada.
 */
export function RutasApp() {
  return (
    <Routes>
      <Route element={<LayoutAutenticacion />}>
        <Route path={RUTA_INICIAR_SESION} element={<PaginaInicioSesion />} />
      </Route>
      <Route element={<RutaProtegida />}>
        {/* Las alertas se consultan dentro de la sesión: `GET /alertas` es privado (RF-02). */}
        <Route
          element={
            <ProveedorAlertas>
              <Outlet />
            </ProveedorAlertas>
          }
        >
          <Route element={<LayoutPrincipal />}>
            <Route index element={<Navigate to={RUTA_INICIO} replace />} />
            {MODULOS.map((modulo) => {
              const Pagina = PAGINAS_IMPLEMENTADAS[modulo.ruta]
              return (
                <Route
                  key={modulo.ruta}
                  path={modulo.ruta}
                  element={Pagina ? <Pagina /> : <PaginaModulo modulo={modulo} />}
                />
              )
            })}
            <Route path="/productos/:id" element={<PaginaDetalleProducto />} />
            <Route path="/entradas/nueva" element={<PaginaRevisionEntrada key="nueva" nueva />} />
            <Route path="/entradas/:id" element={<PaginaRevisionEntrada key="existente" />} />
            <Route path="/facturas/:id" element={<PaginaFactura />} />
            {CatalogoComponentes && (
              <Route
                path="/desarrollo/componentes"
                element={
                  <Suspense fallback={<IndicadorCarga />}>
                    <CatalogoComponentes />
                  </Suspense>
                }
              />
            )}
            <Route path="*" element={<PaginaNoEncontrada />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}
