import { useState } from 'react'
import { DialogoConfirmacion } from '../../components/ui/DialogoConfirmacion'
import estilos from './PanelConfirmacion.module.css'

/** Cancelar deja el documento registrado como cancelado y no toca el inventario (RF-34). */
export function DialogoCancelacion({
  abierto,
  alCerrar,
  alCancelarEntrada,
}: {
  abierto: boolean
  alCerrar: () => void
  alCancelarEntrada: (motivo: string) => Promise<void>
}) {
  const [motivo, setMotivo] = useState('')
  return (
    <DialogoConfirmacion
      abierto={abierto}
      titulo="Cancelar la entrada"
      tono="peligro"
      textoConfirmar="Cancelar la entrada"
      descripcion={
        <>
          <p className={estilos.explicacion}>
            La entrada se descarta sin tocar el inventario ni los costos y deja de aparecer en las
            listas de entradas. Su número vuelve a quedar libre.
          </p>
          <label className={estilos.etiquetaMotivo} htmlFor="motivo-cancelacion">
            Motivo (opcional)
          </label>
          <input
            id="motivo-cancelacion"
            className={estilos.entradaMotivo}
            value={motivo}
            maxLength={500}
            placeholder="Por ejemplo: la mercancía no llegó"
            onChange={(evento) => setMotivo(evento.target.value)}
          />
        </>
      }
      alConfirmar={async () => {
        await alCancelarEntrada(motivo.trim())
        setMotivo('')
        alCerrar()
      }}
      alCancelar={() => {
        setMotivo('')
        alCerrar()
      }}
    />
  )
}
