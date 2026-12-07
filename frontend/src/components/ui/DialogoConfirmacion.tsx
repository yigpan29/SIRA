import { useState, type ReactNode } from 'react'
import { Alerta } from './Alerta'
import { Boton } from './Boton'
import { Modal } from './Modal'

interface PropsDialogoConfirmacion {
  abierto: boolean
  titulo: string
  descripcion: ReactNode
  /** Verbo de la acción, igual que el resultado: "Desactivar producto". */
  textoConfirmar: string
  /** `peligro` para operaciones que alteran existencias o desactivan registros. */
  tono?: 'normal' | 'peligro'
  /** Puede ser asíncrona; si lanza un error, se muestra y el diálogo sigue abierto. */
  alConfirmar: () => void | Promise<void>
  alCancelar: () => void
}

/** Confirmación previa a operaciones que alteran existencias o desactivan (PRD §11). */
export function DialogoConfirmacion({
  abierto,
  titulo,
  descripcion,
  textoConfirmar,
  tono = 'normal',
  alConfirmar,
  alCancelar,
}: PropsDialogoConfirmacion) {
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cancelar = () => {
    setError(null)
    alCancelar()
  }

  const confirmar = async () => {
    setProcesando(true)
    setError(null)
    try {
      await alConfirmar()
    } catch (motivo) {
      setError(motivo instanceof Error && motivo.message ? motivo.message : 'No se pudo completar la operación.')
    } finally {
      setProcesando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      alCerrar={cancelar}
      titulo={titulo}
      descripcion={descripcion}
      bloqueado={procesando}
      pie={
        <>
          <Boton variante="secundario" onClick={cancelar} disabled={procesando} data-foco-inicial>
            Cancelar
          </Boton>
          <Boton variante={tono === 'peligro' ? 'peligro' : 'primario'} onClick={confirmar} cargando={procesando}>
            {textoConfirmar}
          </Boton>
        </>
      }
    >
      {error && <Alerta tono="error" titulo="No se completó la operación">{error}</Alerta>}
    </Modal>
  )
}
