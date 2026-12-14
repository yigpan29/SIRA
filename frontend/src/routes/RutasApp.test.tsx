import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { ProveedorAvisos } from '../components/ui/ProveedorAvisos'
import { ProveedorSesion } from '../features/autenticacion/ProveedorSesion'
import { simularApi } from '../test/simularApi'
import { MODULOS } from './modulos'
import { RutasApp } from './RutasApp'

/** Renderiza la aplicación en una ruta y espera a que el estado de servicios se resuelva. */
async function renderizarEn(ruta: string) {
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
  await screen.findByText('Servicios conectados')
  return usuario
}

function menuModulos() {
  return screen.getByRole('navigation', { name: 'Módulos' })
}

function enlacesActivos() {
  return within(menuModulos())
    .getAllByRole('link')
    .filter((enlace) => enlace.getAttribute('aria-current') === 'page')
}

/** Módulos implementados (issues 04 a 09): ya no muestran la página provisional. */
const IMPLEMENTADOS = new Set([
  '/dashboard',
  '/productos',
  '/proveedores',
  '/entradas',
  '/facturas',
  '/reportes',
  '/auditoria',
])

/** Módulos implementados que no son un listado: el dashboard son indicadores y gráficos. */
const SIN_TABLA = new Set(['/dashboard'])

describe('Navegación de la aplicación', () => {
  beforeEach(() => {
    simularApi()
    document.title = ''
  })

  it('el menú muestra los 7 módulos en el orden del PRD', async () => {
    await renderizarEn('/dashboard')
    const enlaces = within(menuModulos()).getAllByRole('link')
    expect(MODULOS.map((m) => m.titulo)).toEqual([
      'Dashboard',
      'Productos',
      'Proveedores',
      'Entradas de inventario',
      'Facturas',
      'Reportes',
      'Auditoría',
    ])
    expect(enlaces.map((enlace) => enlace.textContent)).toEqual(MODULOS.map((m) => m.titulo))
    expect(enlaces.map((enlace) => enlace.getAttribute('href'))).toEqual(MODULOS.map((m) => m.ruta))
  })

  it('la raíz redirige al dashboard y solo su enlace queda activo', async () => {
    await renderizarEn('/')
    // La redirección de "/" ocurre tras verificar la sesión y montar el layout: se espera.
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    const activos = enlacesActivos()
    expect(activos).toHaveLength(1)
    expect(activos[0]).toHaveTextContent('Dashboard')
    // La redirección inicial no roba el foco: la página carga como cualquier otra.
    expect(screen.getByRole('main')).not.toHaveFocus()
  })

  it.each(MODULOS.filter((m) => !IMPLEMENTADOS.has(m.ruta)).map((modulo) => [modulo.titulo, modulo] as const))(
    'la ruta de %s muestra su título, el estado vacío y actualiza la pestaña',
    async (_titulo, modulo) => {
      await renderizarEn(modulo.ruta)
      const principal = screen.getByRole('main')
      expect(within(principal).getByRole('heading', { level: 1, name: modulo.titulo })).toBeInTheDocument()
      expect(within(principal).getByText(modulo.descripcion)).toBeInTheDocument()
      expect(
        within(principal).getByRole('heading', { name: 'Este módulo todavía no está disponible' }),
      ).toBeInTheDocument()
      expect(within(principal).getByText(modulo.proposito)).toBeInTheDocument()
      // Sin datos simulados: ni tablas ni listas de registros (AGENTS §1.3).
      expect(within(principal).queryByRole('table')).not.toBeInTheDocument()
      expect(within(principal).queryByRole('list')).not.toBeInTheDocument()
      expect(document.title).toBe(`${modulo.titulo} | SIRA`)

      const activos = enlacesActivos()
      expect(activos).toHaveLength(1)
      expect(activos[0]).toHaveAttribute('href', modulo.ruta)
    },
  )

  it.each(MODULOS.filter((m) => IMPLEMENTADOS.has(m.ruta)).map((modulo) => [modulo.titulo, modulo] as const))(
    'la ruta de %s muestra el módulo real con datos del backend, no el aviso provisional',
    async (_titulo, modulo) => {
      await renderizarEn(modulo.ruta)
      const principal = screen.getByRole('main')
      expect(within(principal).getByRole('heading', { level: 1, name: modulo.titulo })).toBeInTheDocument()
      expect(within(principal).getByText(modulo.descripcion)).toBeInTheDocument()
      expect(within(principal).queryByText('Este módulo todavía no está disponible')).not.toBeInTheDocument()
      // Listado real: la tabla consulta el backend (aquí, sin registros).
      if (!SIN_TABLA.has(modulo.ruta)) {
        expect(await within(principal).findByRole('table')).toBeInTheDocument()
      } else {
        // El dashboard sin registros no inventa cifras: invita a dar de alta el catálogo.
        expect(await within(principal).findByText('Todavía no hay nada que mostrar')).toBeVisible()
      }
      expect(document.title).toBe(`${modulo.titulo} | SIRA`)
      expect(enlacesActivos()[0]).toHaveAttribute('href', modulo.ruta)
    },
  )

  it('una ruta desconocida muestra "Página no encontrada" sin módulo activo', async () => {
    const usuario = await renderizarEn('/ruta-que-no-existe')
    expect(screen.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeInTheDocument()
    expect(document.title).toBe('Página no encontrada | SIRA')
    expect(enlacesActivos()).toHaveLength(0)

    const volver = screen.getByRole('link', { name: 'Ir al dashboard' })
    expect(volver).toHaveAttribute('href', '/dashboard')
    await usuario.click(volver)
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('al elegir un módulo del menú navega y lleva el foco al contenido', async () => {
    const usuario = await renderizarEn('/dashboard')
    await usuario.click(within(menuModulos()).getByRole('link', { name: 'Productos' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Productos' })).toBeInTheDocument()
    expect(document.title).toBe('Productos | SIRA')
    const principal = screen.getByRole('main')
    expect(principal).toHaveAttribute('id', 'contenido')
    expect(principal).toHaveFocus()
    expect(enlacesActivos().map((enlace) => enlace.textContent)).toEqual(['Productos'])
  })

  it('ofrece un enlace para saltar al contenido como primer elemento enfocable', async () => {
    const usuario = await renderizarEn('/dashboard')
    const saltar = screen.getByRole('link', { name: 'Saltar al contenido' })
    expect(saltar).toHaveAttribute('href', '#contenido')
    expect(document.getElementById('contenido')).toBe(screen.getByRole('main'))
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1')

    await usuario.tab()
    expect(saltar).toHaveFocus()
  })

  it('en desarrollo, el catálogo de componentes carga sin aparecer en el menú', async () => {
    // Vitest ejecuta con import.meta.env.DEV = true, así que la ruta existe.
    expect(import.meta.env.DEV).toBe(true)
    await renderizarEn('/desarrollo/componentes')
    expect(await screen.findByRole('heading', { level: 1, name: 'Catálogo de componentes' })).toBeInTheDocument()
    expect(document.title).toBe('Catálogo de componentes | SIRA')
    expect(within(menuModulos()).queryByRole('link', { name: /catálogo/i })).not.toBeInTheDocument()
    expect(enlacesActivos()).toHaveLength(0)
  })
})
