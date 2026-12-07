import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { IndicadorCarga } from '../components/ui/IndicadorCarga'
import { LayoutPrincipal } from '../components/layout/LayoutPrincipal'
import { PaginaModulo } from '../features/modulos/PaginaModulo'
import { PaginaNoEncontrada } from '../features/modulos/PaginaNoEncontrada'
import { MODULOS, RUTA_INICIO } from './modulos'

// Solo en desarrollo: Vite reemplaza import.meta.env.DEV por `false` en producción y el
// catálogo (con sus datos de demostración) queda fuera de la compilación.
const CatalogoComponentes = import.meta.env.DEV ? lazy(() => import('../features/desarrollo/CatalogoComponentes')) : null

/** Rutas de la aplicación. La protección por sesión se añade en la issue 03. */
export function RutasApp() {
  return (
    <Routes>
      <Route element={<LayoutPrincipal />}>
        <Route index element={<Navigate to={RUTA_INICIO} replace />} />
        {MODULOS.map((modulo) => (
          <Route key={modulo.ruta} path={modulo.ruta} element={<PaginaModulo modulo={modulo} />} />
        ))}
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
    </Routes>
  )
}
