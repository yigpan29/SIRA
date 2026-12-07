import { useEffect, useRef, useState } from 'react'
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Outlet, useLocation, useNavigationType } from 'react-router'
import { BotonIcono } from '../ui/BotonIcono'
import { Campana } from '../ui/Campana'
import { useConsultaMedia } from '../../hooks/useConsultaMedia'
import { usePreferenciaMenu } from '../../hooks/usePreferenciaMenu'
import { MenuLateral } from './MenuLateral'
import estilos from './LayoutPrincipal.module.css'

const ID_MENU = 'menu-principal'
export const CONSULTA_MOVIL = '(max-width: 959.98px)'

/**
 * Estructura común: menú lateral, barra superior con la campana y hoja de trabajo.
 * En escritorio el menú se expande, se contrae a iconos o se oculta, y la preferencia se
 * conserva al recargar. En móvil es un panel superpuesto que se abre con "Abrir menú".
 */
export function LayoutPrincipal() {
  const esMovil = useConsultaMedia(CONSULTA_MOVIL)
  const { contraido, oculto, alternarContraido, alternarOculto } = usePreferenciaMenu()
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
  const estadoMenu = esMovil ? 'movil' : oculto ? 'oculto' : contraido ? 'contraido' : 'expandido'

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
        oculto={!esMovil && oculto}
        alCerrar={cerrarMenu}
        alAlternarContraido={alternarContraido}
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
              etiqueta={oculto ? 'Mostrar menú' : 'Ocultar menú'}
              icono={oculto ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
              ladoTooltip="abajoInicio"
              aria-controls={ID_MENU}
              aria-expanded={!oculto}
              onClick={alternarOculto}
            />
          )}
          {(esMovil || oculto) && <span className={estilos.marca}>SIRA</span>}
          <div className={estilos.herramientas}>
            {/* RF-08: la fuente de alertas llega con la issue 08; hasta entonces, sin datos. */}
            <Campana alertas={null} />
            {/* El cierre de sesión se incorpora con la autenticación (issue 03). */}
          </div>
        </header>

        <main id="contenido" ref={contenido} tabIndex={-1} className={estilos.hoja}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
