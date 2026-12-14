import { describe, expect, it } from 'vitest'
import { avisoCambioEstado, avisoCambiosEstado } from './avisoCambioEstado'

describe('aviso de cambio de estado de existencias', () => {
  it('sin cambio no avisa nada', () => {
    expect(avisoCambioEstado('Cemento', 'DISPONIBLE', 'DISPONIBLE')).toBeNull()
    expect(avisoCambioEstado('Cemento', 'AGOTADO', 'AGOTADO')).toBeNull()
  })

  it('al quedar agotado avisa de la alerta crítica', () => {
    const aviso = avisoCambioEstado('Cemento gris', 'REABASTECER', 'AGOTADO')
    expect(aviso).toEqual({
      tono: 'info',
      mensaje: 'Cemento gris quedó agotado',
      detalle: 'Tiene una alerta crítica en la campana hasta que vuelva a haber existencias.',
    })
  })

  it('al bajar al punto de reorden avisa de que requiere reabastecimiento', () => {
    const aviso = avisoCambioEstado('Arena fina', 'DISPONIBLE', 'REABASTECER')
    expect(aviso?.tono).toBe('info')
    expect(aviso?.mensaje).toBe('Arena fina está en su punto de reorden o por debajo')
    expect(aviso?.detalle).toMatch(/campana/)
  })

  it('al superar el punto de reorden dice que la alerta se resolvió', () => {
    const aviso = avisoCambioEstado('Arena fina', 'AGOTADO', 'DISPONIBLE')
    expect(aviso?.tono).toBe('exito')
    expect(aviso?.mensaje).toBe('Arena fina superó su punto de reorden')
    expect(aviso?.detalle).toMatch(/se resolvió/)
  })

  it('un producto desactivado no se anuncia como resuelto', () => {
    const aviso = avisoCambioEstado('Arena fina', 'AGOTADO', 'INACTIVO')
    expect(aviso).toEqual({ tono: 'info', mensaje: 'Arena fina: inactivo' })
  })
})

describe('aviso de una operación con varias líneas', () => {
  const resuelto = { nombre: 'Cemento', anterior: 'AGOTADO', posterior: 'DISPONIBLE' } as const
  const sinCambio = { nombre: 'Clavos', anterior: 'DISPONIBLE', posterior: 'DISPONIBLE' } as const

  it('sin cambios de estado no avisa', () => {
    expect(avisoCambiosEstado([sinCambio, sinCambio])).toBeNull()
    expect(avisoCambiosEstado([])).toBeNull()
  })

  it('con un solo cambio usa el texto del producto', () => {
    expect(avisoCambiosEstado([resuelto, sinCambio])?.mensaje).toBe(
      'Cemento superó su punto de reorden',
    )
  })

  it('con varios cambios resume en un aviso, sin uno por línea', () => {
    const aviso = avisoCambiosEstado([
      resuelto,
      { nombre: 'Arena', anterior: 'REABASTECER', posterior: 'DISPONIBLE' },
      { nombre: 'Varilla', anterior: 'DISPONIBLE', posterior: 'REABASTECER' },
      sinCambio,
    ])
    expect(aviso?.mensaje).toBe('Cambió el estado de 3 productos')
    expect(aviso?.detalle).toBe(
      '2 productos superaron su punto de reorden y 1 quedó en su punto de reorden o por debajo. La campana ya está al día.',
    )
    expect(aviso?.tono).toBe('info')
  })

  it('si todos se resolvieron el aviso es de éxito', () => {
    const aviso = avisoCambiosEstado([
      resuelto,
      { nombre: 'Arena', anterior: 'REABASTECER', posterior: 'DISPONIBLE' },
    ])
    expect(aviso?.tono).toBe('exito')
  })
})
