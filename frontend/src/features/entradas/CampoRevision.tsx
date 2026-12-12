import { useId, useState } from 'react'
import { CircleAlert } from 'lucide-react'
import estilos from './CampoRevision.module.css'

/**
 * Un dato corregible de la revisión (RF-28).
 *
 * Se guarda al salir del campo, no con un botón por dato: revisar una factura es ir
 * rellenando huecos, y detenerse a pulsar «Guardar» en cada uno sobra. Mientras no se
 * sale, lo escrito no se envía; si el valor no cambió, tampoco.
 *
 * El valor vacío se envía como `null`: un dato que la factura no dejó leer se queda sin
 * leer, nunca en cero (PRD §8.1). Por eso el marcador de posición dice «No legible» y no
 * «0».
 */
export function CampoRevision({
  etiqueta,
  valor,
  alGuardar,
  validar,
  obligatorio = false,
  ancho = 'normal',
  inputMode = 'decimal',
  tipo = 'text',
  deshabilitado = false,
  ausente = 'No legible',
  etiquetaOculta = false,
  compacto = false,
}: {
  etiqueta: string
  /** Valor del backend, o `null` si no se pudo leer. */
  valor: string | null
  /** Devuelve el texto que se envía, o `null` para vaciar el dato. */
  alGuardar: (nuevo: string | null) => Promise<void>
  /** Validación local; el backend es la autoridad (AGENTS §6). */
  validar?: (texto: string) => string | null
  obligatorio?: boolean
  ancho?: 'estrecho' | 'normal' | 'ancho'
  inputMode?: 'decimal' | 'text'
  /** `date` para la fecha de la factura: el navegador ya sabe presentarla y validarla. */
  tipo?: 'text' | 'date'
  deshabilitado?: boolean
  /** Qué sugiere el campo vacío: «Sin dato» cuando no hubo lectura que fallara. */
  ausente?: string
  /** En una tabla el rótulo lo pone la columna: aquí solo lo lee el lector de pantalla. */
  etiquetaOculta?: boolean
  /** Celda de tabla: sin marco en reposo, alineado a la derecha como la columna. */
  compacto?: boolean
}) {
  const id = useId()
  const [texto, setTexto] = useState(valor ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  // El valor del servidor manda: tras guardar, la entrada llega recalculada y el campo
  // la sigue. Se compara durante el render, sin efecto: no hay nada que sincronizar con
  // el exterior, solo un valor que viene de fuera.
  const [valorPrevio, setValorPrevio] = useState(valor)
  if (valor !== valorPrevio) {
    setValorPrevio(valor)
    setTexto(valor ?? '')
    setError(null)
  }

  const guardar = async () => {
    const limpio = texto.trim()
    if (limpio === (valor ?? '')) {
      setError(null)
      return
    }
    if (limpio === '' && obligatorio) {
      setError('Este dato es obligatorio.')
      return
    }
    const problema = limpio === '' ? null : (validar?.(limpio) ?? null)
    if (problema) {
      setError(problema)
      return
    }
    setGuardando(true)
    try {
      await alGuardar(limpio === '' ? null : limpio)
      setError(null)
    } catch (motivo) {
      setError(motivo instanceof Error && motivo.message ? motivo.message : 'No se pudo guardar.')
      setTexto(valor ?? '')
    } finally {
      setGuardando(false)
    }
  }

  const clases = [estilos.campo, estilos[ancho], compacto ? estilos.compacto : '']
  return (
    <div className={clases.filter(Boolean).join(' ')}>
      <label className={etiquetaOculta ? estilos.rotuloOculto : estilos.rotulo} htmlFor={id}>
        {etiqueta}
      </label>
      <div className={estilos.control}>
        <input
          id={id}
          className={estilos.entrada}
          type={tipo}
          value={texto}
          inputMode={tipo === 'date' ? undefined : inputMode}
          disabled={deshabilitado || guardando}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          placeholder={tipo === 'date' ? undefined : ausente}
          onChange={(evento) => setTexto(evento.target.value)}
          onBlur={guardar}
          onKeyDown={(evento) => {
            if (evento.key === 'Enter') {
              evento.preventDefault()
              evento.currentTarget.blur()
            }
            if (evento.key === 'Escape') {
              setTexto(valor ?? '')
              setError(null)
            }
          }}
        />
      </div>
      {error && (
        <p className={estilos.error} id={`${id}-error`}>
          <CircleAlert aria-hidden="true" size={13} />
          {error}
        </p>
      )}
    </div>
  )
}
