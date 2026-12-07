import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RefreshCw } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { BotonIcono } from './BotonIcono'

describe('BotonIcono', () => {
  it('usa la etiqueta como nombre accesible y como texto del tooltip', () => {
    render(<BotonIcono etiqueta="Actualizar listado" icono={<RefreshCw aria-hidden="true" />} />)
    const boton = screen.getByRole('button', { name: 'Actualizar listado' })
    expect(boton).toHaveAttribute('type', 'button')
    const tooltip = screen.getByText('Actualizar listado')
    // El texto visible del tooltip no se anuncia dos veces.
    expect(tooltip).toHaveAttribute('aria-hidden', 'true')
    expect(boton).toContainElement(tooltip)
  })

  it('ejecuta la acción al pulsarlo', async () => {
    const alPulsar = vi.fn()
    render(<BotonIcono etiqueta="Actualizar listado" icono={<RefreshCw aria-hidden="true" />} onClick={alPulsar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar listado' }))
    expect(alPulsar).toHaveBeenCalledOnce()
  })

  it('Esc oculta el tooltip y vuelve a estar disponible al salir', () => {
    const alPulsarTecla = vi.fn()
    render(<BotonIcono etiqueta="Actualizar listado" icono={<RefreshCw aria-hidden="true" />} onKeyDown={alPulsarTecla} />)
    const boton = screen.getByRole('button', { name: 'Actualizar listado' })

    fireEvent.keyDown(boton, { key: 'Escape' })
    expect(boton).toHaveAttribute('data-tooltip-oculto')
    // El manejador propio también se ejecuta.
    expect(alPulsarTecla).toHaveBeenCalledOnce()

    fireEvent.mouseLeave(boton)
    expect(boton).not.toHaveAttribute('data-tooltip-oculto')

    fireEvent.keyDown(boton, { key: 'Escape' })
    fireEvent.blur(boton)
    expect(boton).not.toHaveAttribute('data-tooltip-oculto')
  })
})
