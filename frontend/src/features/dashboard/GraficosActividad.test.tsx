import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { simularApi, llamadasA } from '../../test/simularApi'
import { respuestaJson } from '../../test/simularSalud'
import { GraficoEntradas } from './GraficosActividad'
import { DatoGrafico } from './DatoGrafico'

const montar = (contenido: React.ReactNode) => render(<MemoryRouter>{contenido}</MemoryRouter>)

describe('Gráficos interactivos del dashboard', () => {
  it('filtra estados de entradas y enlaza a las vistas existentes', async () => {
    simularApi({ 'GET /api/v1/entradas/conteos': () => respuestaJson([
      { estado: 'CONFIRMADA', total: 7 }, { estado: 'BORRADOR', total: 3 },
      { estado: 'PENDIENTE_REVISION', total: 2 }, { estado: 'CANCELADA', total: 1 },
    ]) })
    const usuario = userEvent.setup()
    montar(<GraficoEntradas version={0} />)
    expect(await screen.findByRole('link', { name: 'Confirmada' })).toHaveAttribute('href', '/entradas?estado=historial')
    expect(screen.getByRole('link', { name: 'Borrador' })).toHaveAttribute('href', '/entradas?estado=sin_procesar')
    expect(screen.queryByRole('link', { name: 'Cancelada' })).toBeNull()
    await usuario.selectOptions(screen.getByRole('combobox'), 'pendientes')
    expect(screen.queryByRole('link', { name: 'Confirmada' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Pendiente de revisión' })).toBeVisible()
  })

  it('Actualizar vuelve a solicitar los conteos de entradas', async () => {
    const espia = simularApi()
    const { rerender } = montar(<GraficoEntradas version={0} />)
    await screen.findByText(/No hay entradas en estos estados/)
    rerender(<MemoryRouter><GraficoEntradas version={1} /></MemoryRouter>)
    await screen.findByText(/No hay entradas en estos estados/)
    expect(llamadasA(espia, 'GET /api/v1/entradas/conteos')).toHaveLength(2)
  })

  it('el detalle de un gráfico admite foco y se descarta con Escape', async () => {
    const usuario = userEvent.setup()
    montar(<DatoGrafico texto="Existencias: 15 sacos">Barra</DatoGrafico>)
    await usuario.tab()
    const anfitrion = screen.getByText('Barra')
    expect(anfitrion).toHaveFocus()
    expect(anfitrion).toHaveAccessibleDescription('Existencias: 15 sacos')
    await usuario.keyboard('{Escape}')
    expect(anfitrion).toHaveAttribute('data-tooltip-oculto', 'true')
  })
})
