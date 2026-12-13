import { DialogoConfirmacion } from '../../components/ui/DialogoConfirmacion'
import type { ArchivoPendiente } from './archivoRepetido'

/** «¿Aún quieres cargarlo?»: mientras no se responda que sí, no se ha guardado nada. */
export function DialogoArchivoRepetido({
  pendiente,
  alProceder,
  alCerrar,
}: {
  pendiente: ArchivoPendiente | null
  alProceder: (archivo: File) => Promise<void>
  alCerrar: () => void
}) {
  return (
    <DialogoConfirmacion
      abierto={pendiente !== null}
      titulo="Este archivo ya se cargó antes"
      textoConfirmar="Cargar de todos modos"
      descripcion={`${pendiente?.mensaje ?? ''} ¿Quieres cargarlo de todos modos? Si cancelas, no se guarda nada.`}
      alConfirmar={async () => {
        if (pendiente) await alProceder(pendiente.archivo)
      }}
      alCancelar={alCerrar}
    />
  )
}
