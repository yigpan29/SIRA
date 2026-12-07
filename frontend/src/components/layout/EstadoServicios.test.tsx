import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { respuestaJson, SALUD_CORRECTA, simularSalud } from '../../test/simularSalud'
import { EstadoServicios } from './EstadoServicios'

function botonVerificar() {
  return screen.getByRole('button', { name: 'Verificar la conexión de nuevo' })
}

describe('EstadoServicios', () => {
  it('mientras consulta muestra "Verificando conexión…" con el botón bloqueado', async () => {
    simularSalud()
    render(<EstadoServicios />)
    expect(screen.getByRole('status')).toHaveTextContent('Verificando conexión…')
    expect(botonVerificar()).toHaveAttribute('aria-disabled', 'true')
    expect(await screen.findByText('Servicios conectados')).toBeInTheDocument()
  })

  it('consulta GET /api/v1/salud y muestra "Servicios conectados"', async () => {
    const fetch = simularSalud()
    render(<EstadoServicios />)
    expect(await screen.findByText('Servicios conectados')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Servicios conectados')
    expect(botonVerificar()).not.toHaveAttribute('aria-disabled')
    expect(fetch).toHaveBeenCalledOnce()
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/salud')
  })

  it('con la base de datos caída (503) muestra "Base de datos sin conexión"', async () => {
    simularSalud({ ...SALUD_CORRECTA, estado: 'error', base_datos: 'error', revision_migracion: null }, 503)
    render(<EstadoServicios />)
    expect(await screen.findByText('Base de datos sin conexión')).toBeInTheDocument()
  })

  it('con el almacenamiento caído (503) muestra "Almacenamiento de archivos no disponible"', async () => {
    simularSalud({ ...SALUD_CORRECTA, estado: 'error', archivos: 'error' }, 503)
    render(<EstadoServicios />)
    expect(await screen.findByText('Almacenamiento de archivos no disponible')).toBeInTheDocument()
  })

  it('si ambos fallan, prioriza la base de datos', async () => {
    simularSalud({ estado: 'error', base_datos: 'error', revision_migracion: null, archivos: 'error' }, 503)
    render(<EstadoServicios />)
    expect(await screen.findByText('Base de datos sin conexión')).toBeInTheDocument()
  })

  it('sin red muestra "Sin conexión con el servidor"', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    render(<EstadoServicios />)
    expect(await screen.findByText('Sin conexión con el servidor')).toBeInTheDocument()
    expect(botonVerificar()).not.toHaveAttribute('aria-disabled')
  })

  it('si el servidor responde con error (500), no lo confunde con falta de conexión', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response('fallo', { status: 500 })))
    render(<EstadoServicios />)
    expect(await screen.findByText('El servidor respondió con un error')).toBeInTheDocument()
    expect(screen.queryByText('Sin conexión con el servidor')).not.toBeInTheDocument()
  })

  it('mientras repite la consulta, el botón conserva el foco y no lanza otra', async () => {
    const usuario = userEvent.setup()
    let resolver: (respuesta: Response) => void = () => {}
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => Promise.resolve(respuestaJson(SALUD_CORRECTA)))
      .mockImplementation(() => new Promise<Response>((res) => (resolver = res)))
    render(<EstadoServicios />)
    expect(await screen.findByText('Servicios conectados')).toBeInTheDocument()

    await usuario.click(botonVerificar())
    expect(botonVerificar()).toHaveFocus()
    expect(botonVerificar()).toHaveAttribute('aria-disabled', 'true')
    await usuario.click(botonVerificar())
    expect(fetch).toHaveBeenCalledTimes(2)

    resolver(respuestaJson(SALUD_CORRECTA))
    expect(await screen.findByText('Servicios conectados')).toBeInTheDocument()
    expect(botonVerificar()).toHaveFocus()
  })

  it('el botón de verificar repite la consulta y actualiza el estado', async () => {
    const usuario = userEvent.setup()
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(() => Promise.resolve(respuestaJson(SALUD_CORRECTA)))
    render(<EstadoServicios />)
    expect(await screen.findByText('Sin conexión con el servidor')).toBeInTheDocument()

    await usuario.click(botonVerificar())
    expect(await screen.findByText('Servicios conectados')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1][0]).toBe('/api/v1/salud')
  })

  it('cancela la consulta inicial al desmontarse', () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>(() => {}))
    const { unmount } = render(<EstadoServicios />)
    const senal = fetch.mock.calls[0][1]?.signal
    expect(senal).toBeInstanceOf(AbortSignal)
    expect(senal?.aborted).toBe(false)
    unmount()
    expect(senal?.aborted).toBe(true)
  })

  it('compacto (menú contraído) mantiene el estado anunciable y lo muestra como tooltip', async () => {
    simularSalud()
    render(<EstadoServicios compacto />)
    const estado = screen.getByRole('status')
    expect(await screen.findAllByText('Servicios conectados')).toHaveLength(2)
    // Una copia para lectores de pantalla dentro de la región de estado; la otra es el tooltip visual oculto.
    expect(estado.querySelector('.solo-lectores')).toHaveTextContent('Servicios conectados')
    expect(estado.querySelector('[aria-hidden="true"]')).toHaveTextContent('Servicios conectados')
    expect(botonVerificar()).toBeInTheDocument()
  })
})
