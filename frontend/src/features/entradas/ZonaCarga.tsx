import { useRef, useState, type DragEvent } from 'react'
import { FileText, Upload } from 'lucide-react'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { ACEPTA, MAXIMO_MB, validarArchivo } from './validacionArchivo'
import estilos from './ZonaCarga.module.css'

interface PropsZonaCarga {
  /** Se llama con un archivo ya validado en el navegador. */
  alElegir: (archivo: File) => void
  cargando?: boolean
  /** Error devuelto por el backend (su validación es la que manda). */
  error?: string | null
  /** Texto del botón; cambia al sustituir el documento de un borrador. */
  textoBoton?: string
  lecturaIA?: boolean
}

/**
 * Bandeja de recepción: donde se deja la factura que acaba de llegar con la mercancía.
 *
 * No es el rectángulo de línea discontinua con una nube: es una bandeja de papel con el
 * filo de tinta del menú a la izquierda, como la ficha de kárdex del detalle de producto.
 * Al arrastrar un archivo encima, el filo se vuelve cinta amarilla de señalización, el
 * mismo amarillo del anillo de foco: la bandeja «se abre» para recibir.
 *
 * Acepta arrastrar y soltar y la selección normal de archivos. Lo segundo no es un
 * respaldo: en una tableta junto a la mercancía es la única forma cómoda.
 */
export function ZonaCarga({ alElegir, cargando = false, error = null, textoBoton = 'Elegir archivo', lecturaIA = true }: PropsZonaCarga) {
  const campo = useRef<HTMLInputElement>(null)
  const [encima, setEncima] = useState(false)
  const [errorLocal, setErrorLocal] = useState<string | null>(null)

  const aceptar = (archivo: File | undefined) => {
    if (!archivo) return
    const motivo = validarArchivo(archivo)
    setErrorLocal(motivo)
    if (!motivo) alElegir(archivo)
  }

  const alSoltar = (evento: DragEvent<HTMLDivElement>) => {
    evento.preventDefault()
    setEncima(false)
    if (cargando) return
    aceptar(evento.dataTransfer.files[0])
  }

  const alArrastrar = (evento: DragEvent<HTMLDivElement>) => {
    evento.preventDefault()
    if (!cargando) setEncima(true)
  }

  const mensaje = error ?? errorLocal

  return (
    <div>
      <div
        className={[estilos.bandeja, encima ? estilos.encima : null, cargando ? estilos.ocupada : null]
          .filter(Boolean)
          .join(' ')}
        onDragOver={alArrastrar}
        onDragEnter={alArrastrar}
        onDragLeave={() => setEncima(false)}
        onDrop={alSoltar}
      >
        <span className={estilos.icono} aria-hidden="true">
          {encima ? <FileText size={28} strokeWidth={1.5} /> : <Upload size={28} strokeWidth={1.5} />}
        </span>
        <div className={estilos.textos}>
          <p className={estilos.titulo}>
            {encima ? 'Suelta la factura para cargarla' : 'Suelta aquí la factura del proveedor'}
          </p>
          <p className={estilos.detalle}>
            PDF, JPEG o PNG, hasta {MAXIMO_MB} MB. {lecturaIA
              ? 'Se guarda como está; leerla con la IA es el siguiente paso y lo decides tú.'
              : 'Se conserva como respaldo. Los datos se registran a mano, sin lectura con IA.'}
          </p>
        </div>
        <Boton
          variante="primario"
          cargando={cargando}
          icono={<Upload aria-hidden="true" size={16} />}
          onClick={() => campo.current?.click()}
        >
          {cargando ? 'Cargando…' : textoBoton}
        </Boton>
        <input
          ref={campo}
          type="file"
          className="solo-lectores"
          accept={ACEPTA}
          aria-label="Factura en PDF, JPEG o PNG"
          onChange={(evento) => {
            aceptar(evento.target.files?.[0])
            // Permite volver a elegir el mismo archivo tras corregir un error.
            evento.target.value = ''
          }}
        />
      </div>
      {mensaje && (
        <div className={estilos.error}>
          <Alerta tono="error" titulo="No se pudo cargar la factura">
            {mensaje}
          </Alerta>
        </div>
      )}
    </div>
  )
}
