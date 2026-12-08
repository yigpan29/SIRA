import { useEffect, useId, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import estilos from './CampoBusqueda.module.css'

interface PropsCampoBusqueda {
  /** Rótulo visible del campo ("Buscar"). */
  etiqueta: string
  /** Búsqueda aplicada (la de la URL). Si cambia por fuera (Atrás, un enlace), el campo la sigue. */
  valor: string
  /** Se llama con el texto ya recortado: al dejar de escribir, con Enter o al borrar. */
  alBuscar: (texto: string) => void
  placeholder?: string
  maxLength?: number
  /** Milisegundos sin escribir antes de buscar. */
  espera?: number
}

/**
 * Búsqueda que se aplica sola mientras se escribe (sin botón "Aplicar"): ahorra un clic en la
 * operación más frecuente del listado. Enter busca en el acto y Esc o la ✕ borran el texto.
 */
export function CampoBusqueda({
  etiqueta,
  valor,
  alBuscar,
  placeholder,
  maxLength = 200,
  espera = 300,
}: PropsCampoBusqueda) {
  const id = useId()
  const entrada = useRef<HTMLInputElement>(null)
  const [texto, setTexto] = useState(valor)
  const [valorPrevio, setValorPrevio] = useState(valor)
  if (valor !== valorPrevio) {
    setValorPrevio(valor)
    if (texto.trim() !== valor) setTexto(valor)
  }

  // La función del padre cambia en cada render; el temporizador usa siempre la última.
  const alBuscarActual = useRef(alBuscar)
  useEffect(() => {
    alBuscarActual.current = alBuscar
  })

  useEffect(() => {
    const recortado = texto.trim()
    if (recortado === valor) return
    const temporizador = window.setTimeout(() => alBuscarActual.current(recortado), espera)
    return () => window.clearTimeout(temporizador)
  }, [texto, valor, espera])

  const borrar = () => {
    setTexto('')
    if (valor !== '') alBuscar('')
    entrada.current?.focus()
  }

  return (
    <div className={estilos.campo}>
      <label htmlFor={id} className={estilos.etiqueta}>
        {etiqueta}
      </label>
      <div className={estilos.caja}>
        <Search aria-hidden="true" size={16} className={estilos.lupa} />
        <input
          ref={entrada}
          id={id}
          type="search"
          className={estilos.entrada}
          value={texto}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          onChange={(evento) => setTexto(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === 'Enter') {
              evento.preventDefault()
              if (texto.trim() !== valor) alBuscar(texto.trim())
            } else if (evento.key === 'Escape' && texto !== '') {
              evento.preventDefault()
              borrar()
            }
          }}
        />
        {texto !== '' && (
          <button type="button" className={estilos.borrar} onClick={borrar} aria-label="Borrar búsqueda">
            <X aria-hidden="true" size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
