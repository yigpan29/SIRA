import { useState } from 'react'
import { Boton } from '../../components/ui/Boton'

export function RevisionMonetaria({ problemas, guardar }: {
  problemas: string[]
  guardar: (motivo: string) => Promise<void>
}) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (problemas.length === 0) return null
  const esDescuento = problemas.some((p) => /descuento|porcentaje/i.test(p))
  const enviar = async () => {
    setGuardando(true)
    setError(null)
    try { await guardar('Cifras verificadas por la persona usuaria en el documento.') }
    catch { setError('No se pudo guardar. Inténtalo de nuevo.') }
    finally { setGuardando(false) }
  }
  return <details>
    <summary>{esDescuento ? 'Revisar descuento' : 'Revisar importe'}</summary>
    <p>{esDescuento ? 'Comprueba el descuento de esta fila en la factura.' : 'Comprueba estas cifras en la factura.'}</p>
    <Boton cargando={guardando} onClick={() => void enviar()}>Los datos son correctos</Boton>
    {error && <p role="alert">{error}</p>}
  </details>
}
