import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  CLAVE_PREFERENCIA_MENU,
  PREFERENCIA_MENU_INICIAL,
  leerPreferenciaMenu,
  usePreferenciaMenu,
} from './usePreferenciaMenu'

describe('leerPreferenciaMenu', () => {
  it('sin preferencia guardada devuelve el menú expandido y visible', () => {
    expect(leerPreferenciaMenu()).toEqual({ contraido: false, oculto: false })
  })

  it('lee una preferencia válida', () => {
    window.localStorage.setItem(CLAVE_PREFERENCIA_MENU, JSON.stringify({ contraido: true, oculto: false }))
    expect(leerPreferenciaMenu()).toEqual({ contraido: true, oculto: false })
  })

  it.each([
    ['JSON inválido', '{contraido:'],
    ['un valor que no es objeto', '"contraido"'],
    ['tipos incorrectos', JSON.stringify({ contraido: 'si', oculto: 0 })],
    ['campos ausentes', JSON.stringify({ contraido: true })],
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
  it('alterna contraído y oculto por separado y guarda cada cambio', () => {
    const { result } = renderHook(() => usePreferenciaMenu())
    act(() => result.current.alternarContraido())
    expect(result.current).toMatchObject({ contraido: true, oculto: false })
    act(() => result.current.alternarOculto())
    expect(result.current).toMatchObject({ contraido: true, oculto: true })
    expect(JSON.parse(window.localStorage.getItem(CLAVE_PREFERENCIA_MENU) ?? 'null')).toEqual({ contraido: true, oculto: true })
  })

  it('si no se puede guardar, sigue funcionando durante la sesión', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Cuota excedida', 'QuotaExceededError')
    })
    const { result } = renderHook(() => usePreferenciaMenu())
    act(() => result.current.alternarOculto())
    expect(result.current.oculto).toBe(true)
  })
})
