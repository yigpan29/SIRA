import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import estilos from './Modal.module.css'

export interface PropsModal {
  abierto: boolean
  alCerrar: () => void
  titulo: string
  descripcion?: ReactNode
  children?: ReactNode
  /** Botones de acción, alineados al final. */
  pie?: ReactNode
  /** Impide cerrar con Esc, el fondo o la X (p. ej. mientras se guarda). */
  bloqueado?: boolean
  /** `amplio` para formularios con varias columnas o tablas (p. ej. alta de producto). */
  ancho?: 'normal' | 'amplio'
}

/**
 * Diálogo modal sobre `<dialog>` nativo: el navegador atrapa el foco y bloquea el
 * fondo. Al cerrarse, el foco vuelve al elemento que lo abrió. Un hijo marcado con
 * `data-foco-inicial` recibe el foco al abrir; si no hay, el primero enfocable.
 */
export function Modal({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  children,
  pie,
  bloqueado = false,
  ancho = 'normal',
}: PropsModal) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const disparador = useRef<Element | null>(null)
  const idTitulo = useId()
  const idDescripcion = useId()

  useEffect(() => {
    const elemento = dialogo.current
    if (!elemento) return
    if (abierto && !elemento.open) {
      disparador.current = document.activeElement
      elemento.showModal()
      // Foco inicial explícito (p. ej. "Cancelar" en confirmaciones destructivas).
      elemento.querySelector<HTMLElement>('[data-foco-inicial]')?.focus()
    } else if (!abierto && (elemento.open || disparador.current)) {
      // También si el navegador ya lo cerró por su cuenta (ver onClose): el foco vuelve.
      if (elemento.open) elemento.close()
      if (disparador.current instanceof HTMLElement) disparador.current.focus()
      disparador.current = null
    }
  }, [abierto])

  const cerrarSiSePuede = () => {
    if (!bloqueado) alCerrar()
  }

  return (
    <dialog
      ref={dialogo}
      className={ancho === 'amplio' ? `${estilos.modal} ${estilos.amplio}` : estilos.modal}
      aria-labelledby={idTitulo}
      aria-describedby={descripcion ? idDescripcion : undefined}
      onCancel={(evento) => {
        // Esc: el estado lo controla React, no el navegador.
        evento.preventDefault()
        cerrarSiSePuede()
      }}
      onClose={() => {
        // El navegador puede cerrar el diálogo sin respetar preventDefault (p. ej. Chrome
        // ante un segundo Esc seguido). Si React aún lo da por abierto, se sincroniza:
        // bloqueado → se vuelve a mostrar; si no → se notifica el cierre.
        if (!abierto) return
        if (bloqueado) dialogo.current?.showModal()
        else alCerrar()
      }}
      onClick={(evento) => {
        // Clic en el fondo (el propio <dialog>, fuera de la superficie).
        if (evento.target === evento.currentTarget) cerrarSiSePuede()
      }}
    >
      {abierto && (
        <div className={estilos.superficie}>
          <header className={estilos.cabecera}>
            <h2 id={idTitulo} className={estilos.titulo}>
              {titulo}
            </h2>
            <button
              type="button"
              className={estilos.cerrar}
              onClick={cerrarSiSePuede}
              disabled={bloqueado}
              aria-label="Cerrar"
            >
              <X aria-hidden="true" size={20} />
            </button>
          </header>
          {descripcion && (
            <div id={idDescripcion} className={estilos.descripcion}>
              {descripcion}
            </div>
          )}
          {children && <div className={estilos.contenido}>{children}</div>}
          {pie && <footer className={estilos.pie}>{pie}</footer>}
        </div>
      )}
    </dialog>
  )
}
