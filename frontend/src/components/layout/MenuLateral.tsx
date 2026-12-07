import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { NavLink } from 'react-router'
import { MODULOS } from '../../routes/modulos'
import { EstadoServicios } from './EstadoServicios'
import estilos from './MenuLateral.module.css'

interface PropsMenuLateral {
  id: string
  esMovil: boolean
  abierto: boolean
  alCerrar: () => void
}

export function MenuLateral({ id, esMovil, abierto, alCerrar }: PropsMenuLateral) {
  const oculto = esMovil && !abierto
  const botonCerrar = useRef<HTMLButtonElement>(null)

  // Al abrirse en móvil, el foco entra al panel (el resto de la página queda inerte).
  useEffect(() => {
    if (esMovil && abierto) botonCerrar.current?.focus()
  }, [esMovil, abierto])
  return (
    <aside
      id={id}
      className={estilos.menu}
      data-movil={esMovil || undefined}
      data-abierto={abierto || undefined}
      inert={oculto}
      aria-label="Menú principal"
      // Abierto en móvil es un panel modal: el resto de la página queda inerte.
      role={esMovil && abierto ? 'dialog' : undefined}
      aria-modal={esMovil && abierto ? true : undefined}
    >
      <div className={estilos.marca}>
        <span className={estilos.nombre}>SIRA</span>
        <span className={estilos.lema}>Inventario y registro</span>
        {esMovil && (
          <button ref={botonCerrar} type="button" className={estilos.cerrar} onClick={alCerrar} aria-label="Cerrar menú">
            <X aria-hidden="true" size={22} />
          </button>
        )}
      </div>

      <nav className={estilos.navegacion} aria-label="Módulos">
        <ul className={estilos.lista}>
          {MODULOS.map(({ ruta, titulo, icono: Icono }) => (
            <li key={ruta}>
              <NavLink to={ruta} className={estilos.enlace} onClick={esMovil ? alCerrar : undefined}>
                <Icono aria-hidden="true" size={20} strokeWidth={1.75} />
                <span>{titulo}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className={estilos.pie}>
        <EstadoServicios />
      </div>
    </aside>
  )
}
