import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DURACION_AVISO_MS, useAvisos, type NuevoAviso } from './contextoAvisos'
import { ProveedorAvisos } from './ProveedorAvisos'

const AVISOS: Record<string, NuevoAviso> = {
  exito: { tono: 'exito', mensaje: 'Producto guardado', detalle: 'Código CEM-01' },
  info: { tono: 'info', mensaje: 'Factura en revisión' },
  error: { tono: 'error', mensaje: 'No se pudo guardar el producto' },
}

function Emisor() {
  const { avisar } = useAvisos()
  return (
    <>
      {Object.entries(AVISOS).map(([clave, aviso]) => (
        <button key={clave} type="button" onClick={() => avisar(aviso)}>
          Avisar {clave}
        </button>
      ))}
    </>
  )
}

function renderizar() {
  render(
    <ProveedorAvisos>
      <Emisor />
    </ProveedorAvisos>,
  )
  return { region: screen.getByRole('region', { name: 'Avisos' }) }
}

function avanzar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

describe('ProveedorAvisos', () => {
  // Reloj falso y clics síncronos (fireEvent): con temporizadores falsos de Vitest,
  // userEvent queda esperando un setTimeout(0) que nadie avanza.
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('la región de avisos empieza vacía y tiene una zona educada (aria-live="polite")', () => {
    const { region } = renderizar()
    expect(region).toHaveTextContent('')
    expect(region.querySelector('[aria-live="polite"]')).toBeInTheDocument()
  })

  it('los avisos informativos van en la zona educada y los errores fuera de ella', () => {
    const { region } = renderizar()
    fireEvent.click(screen.getByRole('button', { name: 'Avisar exito' }))
    fireEvent.click(screen.getByRole('button', { name: 'Avisar error' }))
    const educada = region.querySelector('[aria-live="polite"]')
    if (!(educada instanceof HTMLElement)) throw new Error('Falta la zona educada.')
    expect(within(educada).getByText('Producto guardado')).toBeInTheDocument()
    expect(within(educada).queryByRole('alert')).not.toBeInTheDocument()
    expect(within(region).getByRole('alert')).toHaveTextContent('No se pudo guardar el producto')
  })

  it('el plazo se detiene con el puntero encima y vuelve a empezar al salir', () => {
    const { region } = renderizar()
    fireEvent.click(screen.getByRole('button', { name: 'Avisar exito' }))
    const aviso = within(region).getByText('Producto guardado').closest('div')?.parentElement
    if (!aviso) throw new Error('No se encontró el aviso de éxito.')

    avanzar(DURACION_AVISO_MS - 1000)
    fireEvent.mouseEnter(aviso)
    avanzar(DURACION_AVISO_MS * 3)
    expect(within(region).getByText('Producto guardado')).toBeInTheDocument()

    fireEvent.mouseLeave(aviso)
    avanzar(DURACION_AVISO_MS - 1)
    expect(within(region).getByText('Producto guardado')).toBeInTheDocument()
    avanzar(1)
    expect(within(region).queryByText('Producto guardado')).not.toBeInTheDocument()
  })

  it('el plazo se detiene mientras el foco está dentro del aviso', () => {
    const { region } = renderizar()
    fireEvent.click(screen.getByRole('button', { name: 'Avisar info' }))
    const cerrar = within(region).getByRole('button', { name: 'Cerrar aviso' })
    act(() => cerrar.focus())
    avanzar(DURACION_AVISO_MS * 2)
    expect(within(region).getByText('Factura en revisión')).toBeInTheDocument()
  })

  it.each(['exito', 'info'])('el aviso de %s se retira solo tras DURACION_AVISO_MS', (clave) => {
    const { region } = renderizar()
    fireEvent.click(screen.getByRole('button', { name: `Avisar ${clave}` }))
    expect(within(region).getByText(AVISOS[clave].mensaje)).toBeInTheDocument()
    expect(within(region).queryByRole('alert')).not.toBeInTheDocument()

    avanzar(DURACION_AVISO_MS - 1)
    expect(within(region).getByText(AVISOS[clave].mensaje)).toBeInTheDocument()

    avanzar(1)
    expect(within(region).queryByText(AVISOS[clave].mensaje)).not.toBeInTheDocument()
  })

  it('muestra el detalle opcional del aviso', () => {
    const { region } = renderizar()
    fireEvent.click(screen.getByRole('button', { name: 'Avisar exito' }))
    expect(within(region).getByText('Código CEM-01')).toBeInTheDocument()
  })

  it('el aviso de error usa role="alert" y no se retira solo', () => {
    const { region } = renderizar()
    fireEvent.click(screen.getByRole('button', { name: 'Avisar error' }))
    const alerta = within(region).getByRole('alert')
    expect(alerta).toHaveTextContent('No se pudo guardar el producto')

    avanzar(DURACION_AVISO_MS * 10)
    expect(within(region).getByRole('alert')).toHaveTextContent('No se pudo guardar el producto')
  })

  it('"Cerrar aviso" retira solo ese aviso', () => {
    const { region } = renderizar()
    fireEvent.click(screen.getByRole('button', { name: 'Avisar error' }))
    fireEvent.click(screen.getByRole('button', { name: 'Avisar info' }))
    expect(within(region).getAllByRole('button', { name: 'Cerrar aviso' })).toHaveLength(2)

    const alerta = within(region).getByRole('alert')
    fireEvent.click(within(alerta).getByRole('button', { name: 'Cerrar aviso' }))
    expect(within(region).queryByRole('alert')).not.toBeInTheDocument()
    expect(within(region).getByText('Factura en revisión')).toBeInTheDocument()
  })

  it('cerrar un aviso antes de tiempo no afecta a los demás cuando vence su temporizador', () => {
    const { region } = renderizar()
    fireEvent.click(screen.getByRole('button', { name: 'Avisar exito' }))
    fireEvent.click(screen.getByRole('button', { name: 'Avisar error' }))
    const exito = within(region).getByText('Producto guardado').closest('div')?.parentElement
    if (!exito) throw new Error('No se encontró el aviso de éxito.')
    fireEvent.click(within(exito).getByRole('button', { name: 'Cerrar aviso' }))

    avanzar(DURACION_AVISO_MS)
    expect(within(region).queryByText('Producto guardado')).not.toBeInTheDocument()
    expect(within(region).getByRole('alert')).toBeInTheDocument()
  })
})

describe('useAvisos', () => {
  it('falla con un mensaje claro fuera de <ProveedorAvisos>', () => {
    // React registra el error lanzado durante el renderizado; se silencia en la prueba.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderHook(() => useAvisos())).toThrow('useAvisos debe usarse dentro de <ProveedorAvisos>.')
  })
})
