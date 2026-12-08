import { Navigate, Outlet, useLocation } from 'react-router'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { useSesion } from './contextoSesion'
import { RUTA_INICIAR_SESION } from './destinoTrasSesion'
import estilos from './RutaProtegida.module.css'

/** Estado de navegación que recibe la página de inicio de sesión. */
export interface EstadoRedireccionSesion {
  desde: string
}

/** Rutas privadas: solo se muestran con una sesión válida (RF-01). */
export function RutaProtegida() {
  const { estado, reintentar } = useSesion()
  const ubicacion = useLocation()

  if (estado.fase === 'verificando') {
    return (
      <div className={estilos.centro}>
        <IndicadorCarga texto="Verificando sesión…" />
      </div>
    )
  }

  if (estado.fase === 'error') {
    return (
      <main className={estilos.centro}>
        <div className={estilos.aviso}>
          <Alerta
            tono="error"
            titulo="No se pudo verificar la sesión."
            accion={
              <Boton variante="secundario" onClick={reintentar}>
                Reintentar
              </Boton>
            }
          >
            {estado.mensaje}
          </Alerta>
        </div>
      </main>
    )
  }

  if (estado.fase === 'anonima') {
    const desde = `${ubicacion.pathname}${ubicacion.search}${ubicacion.hash}`
    const estadoNavegacion: EstadoRedireccionSesion = { desde }
    return <Navigate to={RUTA_INICIAR_SESION} replace state={estadoNavegacion} />
  }

  return <Outlet />
}
