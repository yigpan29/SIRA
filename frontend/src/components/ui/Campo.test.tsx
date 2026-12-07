import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AreaTexto, Campo, EntradaTexto, Selector } from './Campo'

describe('Campo', () => {
  it('asocia la etiqueta con el control', () => {
    render(
      <Campo etiqueta="Código interno">
        <EntradaTexto />
      </Campo>,
    )
    const entrada = screen.getByLabelText('Código interno')
    expect(entrada.tagName).toBe('INPUT')
    expect(entrada).not.toHaveAttribute('aria-invalid')
    expect(entrada).not.toHaveAttribute('aria-describedby')
  })

  it('vincula la ayuda y el error mediante aria-describedby', () => {
    render(
      <Campo etiqueta="Código interno" ayuda="Debe ser único." error="Ya existe un producto con este código.">
        <EntradaTexto />
      </Campo>,
    )
    const entrada = screen.getByLabelText('Código interno')
    expect(entrada).toHaveAttribute('aria-invalid', 'true')
    expect(entrada).toHaveAccessibleDescription('Debe ser único. Ya existe un producto con este código.')
    expect(screen.getByText('Ya existe un producto con este código.')).toHaveClass('error')
  })

  it('marca los campos opcionales en la etiqueta', () => {
    render(
      <Campo etiqueta="Observaciones" opcional>
        <AreaTexto />
      </Campo>,
    )
    const area = screen.getByLabelText('Observaciones (opcional)')
    expect(area.tagName).toBe('TEXTAREA')
    expect(screen.getByText('(opcional)')).toHaveClass('opcional')
  })

  it('el selector muestra las opciones y se asocia a la etiqueta', () => {
    render(
      <Campo etiqueta="Proveedor">
        <Selector
          defaultValue=""
          opciones={[
            { valor: '1', etiqueta: 'Cementos del Istmo' },
            { valor: '2', etiqueta: 'Arenas del Pacífico' },
          ]}
        >
          <option value="">Todos</option>
        </Selector>
      </Campo>,
    )
    const selector = screen.getByRole('combobox', { name: 'Proveedor' })
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Todos',
      'Cementos del Istmo',
      'Arenas del Pacífico',
    ])
    expect(selector).toHaveValue('')
  })

  it('funciona fuera de un Campo y respeta los atributos propios', () => {
    render(<EntradaTexto aria-label="Buscar" id="buscar" aria-describedby="otra" />)
    const entrada = screen.getByRole('textbox', { name: 'Buscar' })
    expect(entrada).toHaveAttribute('id', 'buscar')
    expect(entrada).toHaveAttribute('aria-describedby', 'otra')
    expect(entrada).not.toHaveAttribute('aria-invalid')
  })
})
