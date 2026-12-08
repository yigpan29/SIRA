import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { respuestaJson } from '../../test/simularSalud'
import { SESION_VALIDA, simularApi, simularSinSesion } from '../../test/simularApi'
import { ProveedorSesion } from './ProveedorSesion'
import { RutaProtegida } from './RutaProtegida'

/** Sustituye a la página de inicio de sesión: muestra el estado de navegación recibido. */
function DestinoInicioSesion() {
  const ubicacion = useLocation()
  return <p data-testid="estado-navegacion">{JSON.stringify(ubicacion.state)}</p>
}

function renderizarEn(ruta: string) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <ProveedorSesion>
        <Routes>
          <Route path="/iniciar-sesion" element={<DestinoInicioSesion />} />
          <Route element={<RutaProtegida />}>
            <Route path="*" element={<h1>Contenido privado</h1>} />
          </Route>
        </Routes>
      </ProveedorSesion>
    </MemoryRouter>,
  )
}

describe('RutaProtegida', () => {
  it('mientras verifica muestra "Verificando sesión…" y no el contenido', async () => {
    simularApi()
    renderizarEn('/productos')
    expect(screen.getByRole('status')).toHaveTextContent('Verificando sesión…')
    expect(screen.queryByText('Contenido privado')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Contenido privado' })).toBeInTheDocument()
  })

  it('sin sesión redirige a /iniciar-sesion recordando la ruta de origen', async () => {
    simularSinSesion()
    renderizarEn('/facturas?numero=001')
    const estado = await screen.findByTestId('estado-navegacion')
    expect(JSON.parse(estado.textContent ?? 'null')).toEqual({ desde: '/facturas?numero=001' })
    expect(screen.queryByText('Contenido privado')).not.toBeInTheDocument()
  })

  it('si no se pudo verificar, muestra el error con "Reintentar" y no redirige', async () => {
    const usuario = userEvent.setup()
    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(() => Promise.resolve(respuestaJson(SESION_VALIDA)))
    renderizarEn('/productos')
    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('No se pudo verificar la sesión.')
    expect(alerta).toHaveTextContent('No se pudo conectar con el servidor.')
    expect(screen.queryByTestId('estado-navegacion')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { name: 'Contenido privado' })).toBeInTheDocument()
  })
})
