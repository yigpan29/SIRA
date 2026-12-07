import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

/**
 * jsdom no traduce la tecla Escape en el evento `cancel` de <dialog> (lo hace el
 * navegador). Se despacha `cancel` directamente, igual que haría el navegador.
 */
function pulsarEscapeEnDialogo(dialogo: HTMLElement) {
  fireEvent(dialogo, new Event('cancel', { cancelable: true }))
}

function ModalConDisparador({ alCerrar = () => {} }: { alCerrar?: () => void }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}>
        Abrir detalle
      </button>
      <Modal
        abierto={abierto}
        alCerrar={() => {
          alCerrar()
          setAbierto(false)
        }}
        titulo="Detalle del producto"
        descripcion="Datos registrados del producto."
        pie={
          <button type="button" data-foco-inicial onClick={() => setAbierto(false)}>
            Listo
          </button>
        }
      >
        <p>Contenido del detalle</p>
      </Modal>
    </>
  )
}

describe('Modal', () => {
  it('cerrado no muestra el diálogo ni su contenido', () => {
    render(<Modal abierto={false} alCerrar={() => {}} titulo="Detalle del producto" />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('Detalle del producto')).not.toBeInTheDocument()
  })

  it('abierto muestra título, descripción, contenido y pie', () => {
    render(
      <Modal
        abierto
        alCerrar={() => {}}
        titulo="Detalle del producto"
        descripcion="Datos registrados del producto."
        pie={<button type="button">Listo</button>}
      >
        <p>Contenido del detalle</p>
      </Modal>,
    )
    const dialogo = screen.getByRole('dialog', { name: 'Detalle del producto' })
    expect(dialogo).toHaveAccessibleDescription('Datos registrados del producto.')
    expect(screen.getByText('Contenido del detalle')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Listo' })).toBeInTheDocument()
  })

  it('sin descripción no declara aria-describedby', () => {
    render(<Modal abierto alCerrar={() => {}} titulo="Detalle del producto" />)
    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-describedby')
  })

  it('Escape, la X y el fondo llaman a alCerrar; un clic dentro no', async () => {
    const usuario = userEvent.setup()
    const alCerrar = vi.fn()
    render(
      <Modal abierto alCerrar={alCerrar} titulo="Detalle del producto">
        <p>Contenido del detalle</p>
      </Modal>,
    )
    const dialogo = screen.getByRole('dialog')

    pulsarEscapeEnDialogo(dialogo)
    expect(alCerrar).toHaveBeenCalledTimes(1)

    await usuario.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(alCerrar).toHaveBeenCalledTimes(2)

    await usuario.click(dialogo)
    expect(alCerrar).toHaveBeenCalledTimes(3)

    await usuario.click(screen.getByText('Contenido del detalle'))
    expect(alCerrar).toHaveBeenCalledTimes(3)
  })

  it('Escape no deja que el navegador cierre el diálogo por su cuenta', () => {
    render(<Modal abierto alCerrar={() => {}} titulo="Detalle del producto" />)
    const evento = new Event('cancel', { cancelable: true })
    fireEvent(screen.getByRole('dialog'), evento)
    expect(evento.defaultPrevented).toBe(true)
  })

  it('bloqueado impide cerrar con Escape, la X o el fondo', async () => {
    const usuario = userEvent.setup()
    const alCerrar = vi.fn()
    render(<Modal abierto bloqueado alCerrar={alCerrar} titulo="Guardando" />)
    const dialogo = screen.getByRole('dialog')

    pulsarEscapeEnDialogo(dialogo)
    await usuario.click(dialogo)
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeDisabled()
    expect(alCerrar).not.toHaveBeenCalled()
  })

  it('enfoca el elemento con data-foco-inicial y devuelve el foco al disparador al cerrar', async () => {
    const usuario = userEvent.setup()
    const alCerrar = vi.fn()
    render(<ModalConDisparador alCerrar={alCerrar} />)
    const disparador = screen.getByRole('button', { name: 'Abrir detalle' })

    await usuario.click(disparador)
    expect(screen.getByRole('dialog', { name: 'Detalle del producto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Listo' })).toHaveFocus()

    pulsarEscapeEnDialogo(screen.getByRole('dialog'))
    expect(alCerrar).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(disparador).toHaveFocus()
  })

  it('si el navegador cierra el diálogo por su cuenta, avisa a alCerrar y devuelve el foco', async () => {
    const usuario = userEvent.setup()
    const alCerrar = vi.fn()
    render(<ModalConDisparador alCerrar={alCerrar} />)
    const disparador = screen.getByRole('button', { name: 'Abrir detalle' })
    await usuario.click(disparador)

    // Simula el cierre nativo (p. ej. un segundo Esc en Chrome) sin pasar por React.
    act(() => (screen.getByRole('dialog') as HTMLDialogElement).close())

    expect(alCerrar).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(disparador).toHaveFocus()
  })

  it('bloqueado, si el navegador cierra el diálogo, se vuelve a mostrar', () => {
    const alCerrar = vi.fn()
    render(<Modal abierto bloqueado alCerrar={alCerrar} titulo="Guardando" />)
    const dialogo = screen.getByRole('dialog') as HTMLDialogElement

    act(() => dialogo.close())

    expect(dialogo.open).toBe(true)
    expect(alCerrar).not.toHaveBeenCalled()
  })
})
