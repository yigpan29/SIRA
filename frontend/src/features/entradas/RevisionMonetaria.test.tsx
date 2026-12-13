import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RevisionMonetaria } from './RevisionMonetaria'

describe('Revisión monetaria breve', () => {
  it('mantiene el aviso plegado y no exige escribir una explicación', async () => {
    const guardar = vi.fn().mockResolvedValue(undefined)
    const usuario = userEvent.setup()
    const { container } = render(<RevisionMonetaria problemas={['El descuento no tiene evidencia.']} guardar={guardar} />)
    expect(container.querySelector('details')).not.toHaveAttribute('open')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByText('El descuento no tiene evidencia.')).not.toBeInTheDocument()
    await usuario.click(screen.getByText('Revisar descuento'))
    await usuario.click(screen.getByRole('button', { name: 'Los datos son correctos' }))
    expect(guardar).toHaveBeenCalledWith('Cifras verificadas por la persona usuaria en el documento.')
  })
  it('informa un fallo sin presentar los datos como revisados', async () => {
    const usuario = userEvent.setup()
    render(<RevisionMonetaria problemas={['El importe no coincide.']} guardar={vi.fn().mockRejectedValue(new Error())} />)
    await usuario.click(screen.getByText('Revisar importe'))
    await usuario.click(screen.getByRole('button', { name: 'Los datos son correctos' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar. Inténtalo de nuevo.')
  })
})
