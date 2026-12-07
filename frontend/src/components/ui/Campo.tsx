import { createContext, useContext, useId, type ComponentPropsWithRef, type ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import estilos from './Campo.module.css'

interface ContextoCampo {
  idControl: string
  idsDescripcion: string | undefined
  invalido: boolean
}

const ContextoCampo = createContext<ContextoCampo | null>(null)

interface PropsCampo {
  etiqueta: string
  ayuda?: string
  error?: string | null
  /** Los campos son obligatorios por defecto; los opcionales se marcan en la etiqueta. */
  opcional?: boolean
  children: ReactNode
}

/** Etiqueta, ayuda y error de un control; el control recibe los ids por contexto. */
export function Campo({ etiqueta, ayuda, error, opcional = false, children }: PropsCampo) {
  const base = useId()
  const idControl = `${base}-control`
  const idAyuda = `${base}-ayuda`
  const idError = `${base}-error`
  const idsDescripcion =
    [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ') || undefined

  return (
    <ContextoCampo.Provider value={{ idControl, idsDescripcion, invalido: Boolean(error) }}>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor={idControl}>
          {etiqueta}
          {opcional && <span className={estilos.opcional}> (opcional)</span>}
        </label>
        {children}
        {ayuda && (
          <p id={idAyuda} className={estilos.ayuda}>
            {ayuda}
          </p>
        )}
        {error && (
          <p id={idError} className={estilos.error}>
            <CircleAlert aria-hidden="true" size={16} />
            {error}
          </p>
        )}
      </div>
    </ContextoCampo.Provider>
  )
}

/** Atributos de accesibilidad que el control toma del `Campo` que lo rodea, si existe. */
function useAtributosControl(propias: {
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: ComponentPropsWithRef<'input'>['aria-invalid']
}) {
  const contexto = useContext(ContextoCampo)
  const describedby =
    [contexto?.idsDescripcion, propias['aria-describedby']].filter(Boolean).join(' ') || undefined
  return {
    id: propias.id ?? contexto?.idControl,
    'aria-describedby': describedby,
    'aria-invalid': contexto?.invalido ? true : propias['aria-invalid'],
  }
}

const unirClases = (...clases: (string | undefined)[]) => clases.filter(Boolean).join(' ')

export function EntradaTexto({ className, ...resto }: ComponentPropsWithRef<'input'>) {
  const atributos = useAtributosControl(resto)
  return <input {...resto} {...atributos} className={unirClases(estilos.control, className)} />
}

interface PropsSelector extends ComponentPropsWithRef<'select'> {
  opciones?: { valor: string; etiqueta: string }[]
}

export function Selector({ className, opciones, children, ...resto }: PropsSelector) {
  const atributos = useAtributosControl(resto)
  return (
    <select {...resto} {...atributos} className={unirClases(estilos.control, className)}>
      {children}
      {opciones?.map((opcion) => (
        <option key={opcion.valor} value={opcion.valor}>
          {opcion.etiqueta}
        </option>
      ))}
    </select>
  )
}

export function AreaTexto({ className, ...resto }: ComponentPropsWithRef<'textarea'>) {
  const atributos = useAtributosControl(resto)
  return (
    <textarea
      {...resto}
      {...atributos}
      className={unirClases(estilos.control, estilos.area, className)}
    />
  )
}
