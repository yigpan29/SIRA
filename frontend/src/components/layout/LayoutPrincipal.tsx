import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, LogOut, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Outlet, useLocation, useNavigationType } from 'react-router'
import { ErrorApi } from '../../api/cliente'
import { useAlertas } from '../../features/alertas/contextoAlertas'
import { useSesion } from '../../features/autenticacion/contextoSesion'
import { Boton } from '../ui/Boton'
import { BotonIcono } from '../ui/BotonIcono'
import { Campana } from '../ui/Campana'
import { useAvisos } from '../ui/contextoAvisos'
import { useConsultaMedia } from '../../hooks/useConsultaMedia'
import { usePreferenciaMenu } from '../../hooks/usePreferenciaMenu'
import { MenuLateral } from './MenuLateral'
import estilos from './LayoutPrincipal.module.css'

const ID_MENU = 'menu-principal'
export const CONSULTA_MOVIL = '(max-width: 959.98px)'

/**
 * Estructura común: menú lateral, barra superior con la campana y la cuenta, y hoja de trabajo.
 * En escritorio un único botón de la barra alterna el menú entre completo (iconos y nombres) y
 * solo iconos; la preferencia se conserva al recargar. En móvil es un panel superpuesto que se
 * abre con "Abrir menú".
 */
export function LayoutPrincipal() {
  const esMovil = useConsultaMedia(CONSULTA_MOVIL)
  const { contraido, alternarContraido } = usePreferenciaMenu()
  const [menuAbierto, setMenuAbierto] = useState(false)
  // El panel solo existe en móvil: al pasar a escritorio se cierra (ajuste durante el
  // renderizado, patrón recomendado por React), así no se reabre al volver a móvil.
  if (!esMovil && menuAbierto) setMenuAbierto(false)
  const contenido = useRef<HTMLElement>(null)
  const botonMenu = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  const tipoNavegacion = useNavigationType()
  const rutaAnterior = useRef(pathname)
  const restaurarFoco = useRef(false)
  const { estado: estadoSesion, cerrar } = useSesion()
  // Alertas vigentes de existencias (RF-08). Las recarga cada operación que mueve
  // existencias, desde `useAlertas().recargar`.
  const { alertas } = useAlertas()
  const { avisar } = useAvisos()
  const [cerrandoSesion, setCerrandoSesion] = useState(false)
  const identificador = estadoSesion.fase === 'autenticada' ? estadoSesion.sesion.identificador : null

  // Al cerrar, la ruta protegida lleva al inicio de sesión. Si falla, la sesión sigue abierta.
  const alCerrarSesion = async () => {
    if (cerrandoSesion) return
    setCerrandoSesion(true)
    try {
      await cerrar()
    } catch (error) {
      setCerrandoSesion(false)
      avisar({
        tono: 'error',
        mensaje: 'No se pudo cerrar la sesión.',
        detalle: error instanceof ErrorApi ? error.message : undefined,
      })
    }
  }

  // Al cerrar el menú móvil, el foco vuelve al botón que lo abrió. Se hace tras el
  // renderizado: antes, la columna aún está inerte y no admite foco.
  useEffect(() => {
    if (!menuAbierto && restaurarFoco.current) {
      restaurarFoco.current = false
      botonMenu.current?.focus()
    }
  }, [menuAbierto])

  // Al cambiar de página, el foco pasa al contenido para lectores de pantalla y teclado.
  // Se declara después del efecto anterior: si se navega desde el menú, gana el contenido.
  // Las redirecciones (REPLACE, p. ej. "/" → "/dashboard" al cargar) no mueven el foco.
  useEffect(() => {
    if (rutaAnterior.current !== pathname) {
      rutaAnterior.current = pathname
      if (tipoNavegacion !== 'REPLACE') contenido.current?.focus()
    }
  }, [pathname, tipoNavegacion])

  const cerrarMenu = () => {
    restaurarFoco.current = true
    setMenuAbierto(false)
  }

  useEffect(() => {
    if (!menuAbierto) return
    const alPulsarTecla = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        restaurarFoco.current = true
        setMenuAbierto(false)
      }
    }
    document.addEventListener('keydown', alPulsarTecla)
    return () => document.removeEventListener('keydown', alPulsarTecla)
  }, [menuAbierto])

  const menuVisible = esMovil && menuAbierto
  const estadoMenu = esMovil ? 'movil' : contraido ? 'contraido' : 'expandido'

  return (
    <div className={estilos.marco} data-menu={estadoMenu}>
      <a href="#contenido" className={estilos.saltar} inert={menuVisible}>
        Saltar al contenido
      </a>

      <MenuLateral
        id={ID_MENU}
        esMovil={esMovil}
        abierto={menuVisible}
        contraido={!esMovil && contraido}
        alCerrar={cerrarMenu}
      />
      {menuVisible && <div className={estilos.velo} aria-hidden="true" onClick={cerrarMenu} />}

      <div className={estilos.columna} inert={menuVisible}>
        <header className={estilos.barra}>
          {esMovil ? (
            <BotonIcono
              ref={botonMenu}
              etiqueta="Abrir menú"
              icono={<Menu aria-hidden="true" />}
              ladoTooltip="abajoInicio"
              aria-controls={ID_MENU}
              aria-expanded={menuAbierto}
              onClick={() => setMenuAbierto(true)}
            />
          ) : (
            <BotonIcono
              etiqueta={contraido ? 'Expandir menú' : 'Contraer menú'}
              icono={contraido ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
              ladoTooltip="abajoInicio"
              aria-controls={ID_MENU}
              aria-expanded={!contraido}
              onClick={alternarContraido}
            />
          )}
          {(esMovil || contraido) && <span className={estilos.marca}>SIRA</span>}
          <div className={estilos.herramientas}>
            <Campana alertas={alertas} />
            {!esMovil && identificador && (
              <span className={estilos.cuenta}>
                <span className="solo-lectores">Sesión iniciada como </span>
                {identificador}
              </span>
            )}
            {esMovil ? (
              <BotonIcono
                etiqueta="Cerrar sesión"
                icono={
                  cerrandoSesion ? (
                    <LoaderCircle className={estilos.girando} aria-hidden="true" />
                  ) : (
                    <LogOut aria-hidden="true" />
                  )
                }
                ladoTooltip="abajoFin"
                aria-busy={cerrandoSesion || undefined}
                aria-disabled={cerrandoSesion || undefined}
                onClick={alCerrarSesion}
              />
            ) : (
              <Boton
                variante="sutil"
                icono={<LogOut aria-hidden="true" />}
                cargando={cerrandoSesion}
                className={estilos.cerrarSesion}
                onClick={alCerrarSesion}
              >
                Cerrar sesión
              </Boton>
            )}
          </div>
        </header>

        <main id="contenido" ref={contenido} tabIndex={-1} className={estilos.hoja}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
