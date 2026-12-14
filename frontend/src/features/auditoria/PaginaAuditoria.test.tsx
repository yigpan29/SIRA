import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../../components/ui/ProveedorAvisos'
import { RutasApp } from '../../routes/RutasApp'
import { eventoAuditoria, eventoDetalle } from '../../test/datosAuditoria'
import { respuestaJson } from '../../test/simularSalud'
import { llamadasA, simularApi, type TablaApi } from '../../test/simularApi'
import type { EventoAuditoria } from '../../types/auditoria'
import { ProveedorSesion } from '../autenticacion/ProveedorSesion'

function renderizar(ruta = '/auditoria') {
  const usuario = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <RutasApp />
        </ProveedorSesion>
      </ProveedorAvisos>
    </MemoryRouter>,
  )
  return usuario
}

const pagina = <T,>(elementos: T[], extra: Record<string, unknown> = {}) => ({
  elementos,
  total: elementos.length,
  pagina: 1,
  por_pagina: 20,
  total_paginas: 1,
  ...extra,
})

const conEventos = (elementos: EventoAuditoria[], extra: TablaApi = {}): TablaApi => ({
  'GET /api/v1/auditoria': () => respuestaJson(pagina(elementos)),
  ...extra,
})

const principal = () => screen.getByRole('main')
const filaDe = async (texto: string) => (await screen.findByText(texto)).closest('tr')!

describe('Registro de auditoría', () => {
  beforeEach(() => {
    document.title = ''
  })

  it('muestra fecha, operación, registro afectado y responsable (RF-49)', async () => {
    simularApi(conEventos([eventoAuditoria()]))
    renderizar()

    expect(await screen.findByRole('heading', { level: 1, name: 'Auditoría' })).toBeInTheDocument()
    const fila = within(await filaDe('Cemento gris 42.5 kg'))
    expect(fila.getByText('Salida de inventario')).toBeInTheDocument()
    expect(fila.getByText('Producto · n.º 7')).toBeInTheDocument()
    expect(fila.getByText('admin')).toBeInTheDocument()
    expect(document.title).toBe('Auditoría | SIRA')
  })

  it('sin eventos no inventa nada: explica cómo se escribe el registro', async () => {
    simularApi(conEventos([]))
    renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Auditoría' })

    expect(
      await within(principal()).findByRole('heading', { name: 'Todavía no hay operaciones registradas' }),
    ).toBeInTheDocument()
  })

  it('el detalle muestra los valores anteriores y posteriores (RF-50)', async () => {
    simularApi(
      conEventos([eventoAuditoria()], {
        'GET /api/v1/auditoria/1': () => respuestaJson(eventoDetalle()),
      }),
    )
    const usuario = renderizar()

    await usuario.click(await screen.findByRole('button', { name: 'Ver detalle del evento n.º 1' }))
    const dialogo = within(await screen.findByRole('dialog'))
    expect(dialogo.getByRole('heading', { name: 'Salida de inventario' })).toBeInTheDocument()
    const fila = within(await dialogo.findByRole('row', { name: /Existencias/ }))
    expect(fila.getByText('25.5000')).toBeInTheDocument()
    expect(fila.getByText('20.0000')).toBeInTheDocument()
    expect(fila.getByLabelText('Cambió en esta operación')).toBeInTheDocument()
    const motivo = within(dialogo.getByRole('row', { name: /Motivo/ }))
    expect(motivo.getByText('Consumo en obra')).toBeInTheDocument()
    expect(motivo.queryByLabelText('Cambió en esta operación')).not.toBeInTheDocument()
    expect(dialogo.getAllByLabelText('Cambió en esta operación')).toHaveLength(1)
    expect(dialogo.getAllByText('Sin valor').length).toBeGreaterThan(0)
    expect(dialogo.getByText('Solo lectura')).toBeInTheDocument()
  })

  it('filtrar por entidad llega a la API y se puede quitar (RF-51)', async () => {
    const espia = simularApi(conEventos([eventoAuditoria()]))
    const usuario = renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Auditoría' })

    await usuario.selectOptions(screen.getByLabelText(/^Entidad/), 'producto')
    expect(llamadasA(espia, 'GET /api/v1/auditoria').at(-1)?.consulta.get('entidad')).toBe('producto')

    await usuario.click(await screen.findByRole('button', { name: /^Quitar filtro Entidad/ }))
    expect(llamadasA(espia, 'GET /api/v1/auditoria').at(-1)?.consulta.get('entidad')).toBeNull()
  })

  it('al filtrar por un día envía el rango completo de ese día local (RF-51)', async () => {
    const espia = simularApi(conEventos([eventoAuditoria()]))
    const usuario = renderizar()
    await screen.findByRole('heading', { level: 1, name: 'Auditoría' })

    await usuario.type(screen.getByLabelText(/^Desde/), '2026-12-10')
    await usuario.type(screen.getByLabelText(/^Hasta/), '2026-12-10')
    await usuario.click(screen.getByRole('button', { name: 'Aplicar filtros' }))

    const consulta = llamadasA(espia, 'GET /api/v1/auditoria').at(-1)!.consulta
    const desde = new Date(consulta.get('desde')!)
    const hasta = new Date(consulta.get('hasta')!)
    expect(hasta.getTime() - desde.getTime()).toBe(24 * 60 * 60 * 1000)
  })

  it('no ofrece ninguna forma de editar ni de borrar un evento (RF-51)', async () => {
    simularApi(conEventos([eventoAuditoria()]))
    renderizar()
    await screen.findByText('Cemento gris 42.5 kg')

    for (const boton of within(principal()).getAllByRole('button')) {
      expect(boton.getAttribute('aria-label') ?? boton.textContent ?? '').not.toMatch(
        /editar|modificar|eliminar|borrar|revertir/i,
      )
    }
  })
})
