import { useEffect, useRef } from 'react'
import { ChevronsLeft, ChevronsRight, X } from 'lucide-react'
import { NavLink } from 'react-router'
import { BotonIcono } from '../ui/BotonIcono'
import { useTooltipDescartable } from '../../hooks/useTooltipDescartable'
import { MODULOS, type Modulo } from '../../routes/modulos'
import { EstadoServicios } from './EstadoServicios'
import estilos from './MenuLateral.module.css'
import tooltip from '../ui/Tooltip.module.css'

interface PropsMenuLateral {
  id: string
  esMovil: boolean
  /** Solo en móvil: el panel superpuesto está abierto. */
  abierto: boolean
  /** Solo en escritorio: iconos con tooltip en lugar de iconos y nombres. */
  contraido: boolean
  /** Solo en escritorio: el menú no ocupa espacio y queda inerte. */
  oculto: boolean
  alCerrar: () => void
  alAlternarContraido: () => void
}

interface PropsEnlaceModulo {
  modulo: Modulo
  contraido: boolean
  alElegir?: () => void
}

/** Enlace a un módulo. Contraído, el nombre pasa a tooltip y sigue siendo su nombre accesible. */
function EnlaceModulo({ modulo: { ruta, titulo, icono: Icono }, contraido, alElegir }: PropsEnlaceModulo) {
  const descartable = useTooltipDescartable<HTMLAnchorElement>()

  return (
    <NavLink
      to={ruta}
      className={contraido ? `${estilos.enlace} ${tooltip.anfitrion}` : estilos.enlace}
      onClick={alElegir}
      // El texto del tooltip está oculto (visibility) y no cuenta para el nombre: se declara aquí.
      aria-label={contraido ? titulo : undefined}
      {...(contraido ? descartable : {})}
    >
      <Icono aria-hidden="true" size={20} strokeWidth={1.75} />
      <span className={contraido ? `${tooltip.tooltip} ${tooltip.derecha}` : estilos.texto}>{titulo}</span>
    </NavLink>
  )
}

export function MenuLateral({ id, esMovil, abierto, contraido, oculto, alCerrar, alAlternarContraido }: PropsMenuLateral) {
  const inerte = esMovil ? !abierto : oculto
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
      data-contraido={contraido || undefined}
      data-oculto={oculto || undefined}
      inert={inerte}
      aria-label="Menú principal"
      // Abierto en móvil es un panel modal: el resto de la página queda inerte.
      role={esMovil && abierto ? 'dialog' : undefined}
      aria-modal={esMovil && abierto ? true : undefined}
    >
      <div className={estilos.cabecera}>
        {!contraido && (
          <p className={estilos.marca}>
            <span className={estilos.nombre}>SIRA</span>
            <span className={estilos.lema}>Inventario y registro</span>
          </p>
        )}
        {esMovil ? (
          <BotonIcono
            ref={botonCerrar}
            etiqueta="Cerrar menú"
            icono={<X aria-hidden="true" />}
            ladoTooltip="abajo"
            className={estilos.control}
            onClick={alCerrar}
          />
        ) : (
          <BotonIcono
            etiqueta={contraido ? 'Expandir menú' : 'Contraer menú'}
            icono={contraido ? <ChevronsRight aria-hidden="true" /> : <ChevronsLeft aria-hidden="true" />}
            ladoTooltip="derecha"
            className={estilos.control}
            aria-controls={id}
            aria-expanded={!contraido}
            onClick={alAlternarContraido}
          />
        )}
      </div>

      <nav className={estilos.navegacion} aria-label="Módulos">
        <ul className={estilos.lista}>
          {MODULOS.map((modulo) => (
            <li key={modulo.ruta}>
              <EnlaceModulo modulo={modulo} contraido={contraido} alElegir={esMovil ? alCerrar : undefined} />
            </li>
          ))}
        </ul>
      </nav>

      <div className={estilos.pie}>
        <EstadoServicios compacto={contraido} />
      </div>
    </aside>
  )
}
