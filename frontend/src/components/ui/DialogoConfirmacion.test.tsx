import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DialogoConfirmacion } from './DialogoConfirmacion'

/** Promesa que la prueba resuelve o rechaza cuando quiere. */
function diferida() {
  let resolver: () => void = () => {}
  let rechazar: (motivo: unknown) => void = () => {}
  const promesa = new Promise<void>((res, rej) => {
    resolver = res
    rechazar = rej
  })
  return { promesa, resolver, rechazar }
}

interface PropsPrueba {
  alConfirmar: () => void | Promise<void>
  alCancelar?: () => void
}

/** Botón disparador + diálogo; al confirmar con éxito, el diálogo se cierra. */
function ConfirmacionConDisparador({ alConfirmar, alCancelar = () => {} }: PropsPrueba) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}>
        Desactivar Cemento gris
      </button>
      <DialogoConfirmacion
        abierto={abierto}
        titulo="¿Desactivar producto?"
        descripcion="El producto dejará de aparecer en las búsquedas."
        textoConfirmar="Desactivar producto"
        tono="peligro"
        alConfirmar={async () => {
          await alConfirmar()
          setAbierto(false)
        }}
        alCancelar={() => {
          alCancelar()
          setAbierto(false)
        }}
      />
    </>
  )
}

async function abrir(props: PropsPrueba) {
  const usuario = userEvent.setup()
  render(<ConfirmacionConDisparador {...props} />)
  const disparador = screen.getByRole('button', { name: 'Desactivar Cemento gris' })
  await usuario.click(disparador)
  const dialogo = screen.getByRole('dialog', { name: '¿Desactivar producto?' })
  return {
    usuario,
    disparador,
    dialogo,
    cancelar: within(dialogo).getByRole('button', { name: 'Cancelar' }),
    confirmar: within(dialogo).getByRole('button', { name: 'Desactivar producto' }),
  }
}

describe('DialogoConfirmacion', () => {
  it('muestra título y descripción, con el foco inicial en Cancelar', async () => {
    const { dialogo, cancelar, confirmar } = await abrir({ alConfirmar: () => {} })
    expect(dialogo).toHaveAccessibleDescription('El producto dejará de aparecer en las búsquedas.')
    expect(cancelar).toHaveAttribute('data-foco-inicial')
    expect(cancelar).toHaveFocus()
    expect(confirmar).toHaveClass('peligro')
  })

  it('Cancelar llama a alCancelar, cierra y devuelve el foco al disparador', async () => {
    const alCancelar = vi.fn()
    const alConfirmar = vi.fn()
    const { usuario, disparador, cancelar } = await abrir({ alConfirmar, alCancelar })
    await usuario.click(cancelar)
    expect(alCancelar).toHaveBeenCalledOnce()
    expect(alConfirmar).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(disparador).toHaveFocus()
  })

  it('Escape llama a alCancelar', async () => {
    const alCancelar = vi.fn()
    const { dialogo } = await abrir({ alConfirmar: () => {}, alCancelar })
    // jsdom no convierte Escape en `cancel`; se despacha como lo haría el navegador.
    fireEvent(dialogo, new Event('cancel', { cancelable: true }))
    expect(alCancelar).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('mientras confirma, bloquea los botones y no se puede cerrar', async () => {
    const pendiente = diferida()
    const alCancelar = vi.fn()
    const { usuario, disparador, dialogo, cancelar, confirmar } = await abrir({
      alConfirmar: () => pendiente.promesa,
      alCancelar,
    })

    await usuario.click(confirmar)
    expect(confirmar).toHaveAttribute('aria-busy', 'true')
    expect(confirmar).toHaveAttribute('aria-disabled', 'true')
    expect(cancelar).toBeDisabled()
    expect(within(dialogo).getByRole('button', { name: 'Cerrar' })).toBeDisabled()
    fireEvent(dialogo, new Event('cancel', { cancelable: true }))
    expect(alCancelar).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await act(async () => pendiente.resolver())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(disparador).toHaveFocus()
  })

  it('si la confirmación falla, muestra el error y sigue abierto', async () => {
    const pendiente = diferida()
    const { usuario, dialogo, cancelar, confirmar } = await abrir({ alConfirmar: () => pendiente.promesa })

    await usuario.click(confirmar)
    await act(async () => pendiente.rechazar(new Error('El producto tiene existencias pendientes.')))

    const alerta = within(dialogo).getByRole('alert')
    expect(alerta).toHaveTextContent('No se completó la operación')
    expect(alerta).toHaveTextContent('El producto tiene existencias pendientes.')
    expect(screen.getByRole('dialog', { name: '¿Desactivar producto?' })).toBeInTheDocument()
    expect(confirmar).not.toHaveAttribute('aria-disabled')
    expect(confirmar).not.toHaveAttribute('aria-busy')
    expect(cancelar).toBeEnabled()
    // El foco del teclado no se pierde: sigue en el botón que se pulsó.
    expect(confirmar).toHaveFocus()
  })

  it('un rechazo sin mensaje muestra un texto genérico en español', async () => {
    const { usuario, dialogo, confirmar } = await abrir({ alConfirmar: () => Promise.reject('fallo') })
    await usuario.click(confirmar)
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('No se pudo completar la operación.')
  })

  it('al cancelar tras un error, el error no reaparece al volver a abrir', async () => {
    const { usuario, disparador, dialogo, cancelar, confirmar } = await abrir({
      alConfirmar: () => Promise.reject(new Error('Conflicto de estado.')),
    })
    await usuario.click(confirmar)
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Conflicto de estado.')

    await usuario.click(cancelar)
    await usuario.click(disparador)
    expect(screen.getByRole('dialog', { name: '¿Desactivar producto?' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
