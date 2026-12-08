import { Outlet } from 'react-router'
import { EstadoServicios } from './EstadoServicios'
import estilos from './LayoutAutenticacion.module.css'

// Año del pie, calculado al cargar la aplicación (no en cada renderizado).
const ANIO_ACTUAL = new Date().getFullYear()

/**
 * Layout de las pantallas sin sesión (issue 03): "portada institucional". Ocupa toda la
 * ventana y no tiene menú lateral, barra superior, campana ni navegación; el layout principal
 * solo aparece tras iniciar sesión.
 *
 * Izquierda, el panel de tinta con la retícula técnica, la marca y el nombre del sistema.
 * Derecha, el panel de papel que recibe la página (`Outlet`).
 */
export function LayoutAutenticacion() {
  return (
    <div className={estilos.portada}>
      <div className={estilos.panelMarca}>
        <p className={estilos.marca}>SIRA</p>
        <div className={estilos.presentacion}>
          <p className={estilos.nombreSistema}>Sistema de Inventario y Registro Automatizado</p>
          <p className={estilos.resumen}>
            Registra facturas de compra, controla existencias y sigue el costo de cada producto.
          </p>
        </div>
        <div className={estilos.pie}>
          <EstadoServicios />
          <p className={estilos.derechos}>© {ANIO_ACTUAL} SIRA</p>
        </div>
      </div>
      <main className={estilos.panelAcceso}>
        <Outlet />
      </main>
    </div>
  )
}
