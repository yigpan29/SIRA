import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  CLAVE_PREFERENCIA_MENU,
  PREFERENCIA_MENU_INICIAL,
  leerPreferenciaMenu,
  usePreferenciaMenu,
} from './usePreferenciaMenu'

describe('leerPreferenciaMenu', () => {
  it('sin preferencia guardada devuelve el menú expandido', () => {
    expect(leerPreferenciaMenu()).toEqual({ contraido: false })
  })

  it('lee una preferencia válida', () => {
    window.localStorage.setItem(CLAVE_PREFERENCIA_MENU, JSON.stringify({ contraido: true }))
    expect(leerPreferenciaMenu()).toEqual({ contraido: true })
  })

  it('de una preferencia anterior con "oculto" conserva solo "contraido"', () => {
    window.localStorage.setItem(CLAVE_PREFERENCIA_MENU, JSON.stringify({ contraido: true, oculto: true }))
    expect(leerPreferenciaMenu()).toEqual({ contraido: true })
  })

  it.each([
    ['JSON inválido', '{contraido:'],
    ['un valor que no es objeto', '"contraido"'],
    ['tipos incorrectos', JSON.stringify({ contraido: 'si' })],
    ['campos ausentes', JSON.stringify({ oculto: true })],
  ])('con %s vuelve al valor inicial', (_caso, valor) => {
    window.localStorage.setItem(CLAVE_PREFERENCIA_MENU, valor)
    expect(leerPreferenciaMenu()).toEqual(PREFERENCIA_MENU_INICIAL)
  })

  it('si el almacenamiento no está disponible, usa el valor inicial', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Acceso denegado', 'SecurityError')
    })
    expect(leerPreferenciaMenu()).toEqual(PREFERENCIA_MENU_INICIAL)
  })
})

describe('usePreferenciaMenu', () => {
  it('alterna entre expandido y contraído y guarda cada cambio', () => {
    const { result } = renderHook(() => usePreferenciaMenu())
    act(() => result.current.alternarContraido())
    expect(result.current.contraido).toBe(true)
    expect(JSON.parse(window.localStorage.getItem(CLAVE_PREFERENCIA_MENU) ?? 'null')).toEqual({ contraido: true })
    act(() => result.current.alternarContraido())
    expect(result.current.contraido).toBe(false)
    expect(JSON.parse(window.localStorage.getItem(CLAVE_PREFERENCIA_MENU) ?? 'null')).toEqual({ contraido: false })
  })

  it('si no se puede guardar, sigue funcionando durante la sesión', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Cuota excedida', 'QuotaExceededError')
    })
    const { result } = renderHook(() => usePreferenciaMenu())
    act(() => result.current.alternarContraido())
    expect(result.current.contraido).toBe(true)
  })
})
