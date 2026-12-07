// Configuración común de Vitest + Testing Library.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { establecerTokenCsrf } from '../api/cliente'

afterEach(() => {
  cleanup()
  // La preferencia del menú (y cualquier otro dato guardado) no pasa de una prueba a otra.
  window.localStorage.clear()
  // El token CSRF vive en memoria del módulo: tampoco pasa de una prueba a otra.
  establecerTokenCsrf(null)
})

// jsdom no implementa showModal/close de <dialog>: se emulan con el atributo `open`.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}

// matchMedia: escritorio por defecto. Se reinstala antes de cada prueba para que una
// simulación de móvil (o un cambio de tamaño) de una prueba no pase a la siguiente.
function matchMediaEscritorio(consulta: string): MediaQueryList {
  return {
    matches: false,
    media: consulta,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }
}

beforeEach(() => {
  window.matchMedia = vi.fn(matchMediaEscritorio)
})
