import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CampoBusqueda } from './CampoBusqueda'

/** Simula la URL: el valor aplicado vive fuera del campo, como en los listados. */
function Envoltorio({ alBuscar, inicial = '' }: { alBuscar: (texto: string) => void; inicial?: string }) {
  const [valor, setValor] = useState(inicial)
  return (
    <>
      <CampoBusqueda
        etiqueta="Buscar"
        valor={valor}
        alBuscar={(texto) => {
          alBuscar(texto)
          setValor(texto)
        }}
      />
      <button type="button" onClick={() => setValor('')}>
        Navegar sin búsqueda
      </button>
    </>
  )
}

describe('CampoBusqueda', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('busca una sola vez al dejar de escribir, con el texto recortado', async () => {
    const alBuscar = vi.fn()
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<Envoltorio alBuscar={alBuscar} />)
    await usuario.type(screen.getByLabelText('Buscar'), '  cemento ')
    expect(alBuscar).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(300))
    expect(alBuscar.mock.calls).toEqual([['cemento']])
  })

  it('Enter busca en el acto', async () => {
    const alBuscar = vi.fn()
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<Envoltorio alBuscar={alBuscar} />)
    await usuario.type(screen.getByLabelText('Buscar'), 'saco{Enter}')
    expect(alBuscar.mock.calls).toEqual([['saco']])
    act(() => vi.advanceTimersByTime(1000))
    expect(alBuscar).toHaveBeenCalledOnce()
  })

  it('la ✕ y Esc borran el texto y la búsqueda aplicada', async () => {
    const alBuscar = vi.fn()
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<Envoltorio alBuscar={alBuscar} inicial="gris" />)
    const campo = screen.getByLabelText('Buscar')
    expect(campo).toHaveValue('gris')

    await usuario.click(screen.getByRole('button', { name: 'Borrar búsqueda' }))
    expect(campo).toHaveValue('')
    expect(campo).toHaveFocus()
    expect(alBuscar).toHaveBeenLastCalledWith('')
    expect(screen.queryByRole('button', { name: 'Borrar búsqueda' })).not.toBeInTheDocument()

    await usuario.type(campo, 'arena{Enter}')
    await usuario.keyboard('{Escape}')
    expect(campo).toHaveValue('')
    expect(alBuscar).toHaveBeenLastCalledWith('')
  })

  it('sigue a la búsqueda aplicada cuando cambia por fuera (Atrás, un enlace)', async () => {
    const alBuscar = vi.fn()
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<Envoltorio alBuscar={alBuscar} inicial="gris" />)
    await usuario.click(screen.getByRole('button', { name: 'Navegar sin búsqueda' }))
    expect(screen.getByLabelText('Buscar')).toHaveValue('')
    act(() => vi.advanceTimersByTime(1000))
    expect(alBuscar).not.toHaveBeenCalled()
  })
})
