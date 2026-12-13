import { useId, useState } from 'react'
import { CircleAlert, Minus, Plus } from 'lucide-react'
import { aEscalado, sumarEntero } from '../../lib/cantidades'
import estilos from './CampoRevision.module.css'

/**
 * Un dato corregible de la revisión (RF-28).
 *
 * Se guarda al salir del campo, no con un botón por dato: revisar una factura es ir
 * rellenando huecos, y detenerse a pulsar «Guardar» en cada uno sobra. Mientras no se
 * sale, lo escrito no se envía; si el valor no cambió, tampoco.
 *
 * Las cifras que se ajustan de una en una —cantidad y factor— llevan contador: dos pasos
 * a los lados de la casilla y las flechas del teclado. Un paso guarda al instante, porque
 * pulsarlo ya es la decisión; lo que se escribe a mano sigue guardándose al salir.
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
  contador = false,
  minimo = '1',
  partidaVacia = null,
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
  inputMode?: 'decimal' | 'numeric' | 'text'
  /** `date` para la fecha de la factura: el navegador ya sabe presentarla y validarla. */
  tipo?: 'text' | 'date'
  deshabilitado?: boolean
  /** Qué sugiere el campo vacío: «Sin dato» cuando no hubo lectura que fallara. */
  ausente?: string
  /** En una tabla el rótulo lo pone la columna: aquí solo lo lee el lector de pantalla. */
  etiquetaOculta?: boolean
  /** Celda de tabla: sin marco en reposo, alineado a la derecha como la columna. */
  compacto?: boolean
  /** Flanquea la cifra con «−» y «+» de uno en uno: cantidades y factores se ajustan así. */
  contador?: boolean
  /** Suelo del contador; por debajo, «−» se apaga. No limita lo que se escribe a mano. */
  minimo?: string
  /** De qué parte el contador con el campo vacío: el valor que ya se estaría aplicando. */
  partidaVacia?: string | null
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

  /**
   * Un paso del contador guarda al instante, sin esperar a salir del campo: pulsar «+» ya
   * es la decisión tomada, y pedir además que se salga del campo sería pedirlo dos veces.
   */
  const pasar = async (paso: number) => {
    const partida = texto.trim() === '' ? (partidaVacia ?? '') : texto
    const siguiente = sumarEntero(partida, paso, { minimo })
    if (siguiente === texto.trim()) return
    setTexto(siguiente)
    const problema = validar?.(siguiente) ?? null
    if (problema) {
      setError(problema)
      return
    }
    setGuardando(true)
    try {
      await alGuardar(siguiente)
      setError(null)
    } catch (motivo) {
      setError(motivo instanceof Error && motivo.message ? motivo.message : 'No se pudo guardar.')
      setTexto(valor ?? '')
    } finally {
      setGuardando(false)
    }
  }
  const actual = texto.trim() === '' ? (partidaVacia ?? '') : texto.trim()
  const enElSuelo = actual === '' || !/^\d+(\.\d+)?$/.test(actual) || aEscalado(actual) <= aEscalado(minimo)

  const clases = [estilos.campo, estilos[ancho], compacto ? estilos.compacto : '', contador ? estilos.conContador : '']
  return (
    <div className={clases.filter(Boolean).join(' ')}>
      <label className={etiquetaOculta ? estilos.rotuloOculto : estilos.rotulo} htmlFor={id}>
        {etiqueta}
      </label>
      <div className={estilos.control}>
        {contador && (
          <button
            type="button"
            className={estilos.paso}
            aria-label={`Restar 1: ${etiqueta}`}
            disabled={deshabilitado || guardando || enElSuelo}
            onClick={() => void pasar(-1)}
          >
            <Minus aria-hidden="true" size={13} />
          </button>
        )}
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
            // Las flechas suben y bajan de uno en uno, como en una hoja de cálculo: quien
            // revisa con el teclado no tiene que ir al ratón para usar el contador.
            if (contador && (evento.key === 'ArrowUp' || evento.key === 'ArrowDown')) {
              evento.preventDefault()
              void pasar(evento.key === 'ArrowUp' ? 1 : -1)
              return
            }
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
        {contador && (
          <button
            type="button"
            className={estilos.paso}
            aria-label={`Sumar 1: ${etiqueta}`}
            disabled={deshabilitado || guardando}
            onClick={() => void pasar(1)}
          >
            <Plus aria-hidden="true" size={13} />
          </button>
        )}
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
