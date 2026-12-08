import { describe, expect, it } from 'vitest'
import { proveedor } from '../../test/datosInventario'
import { validarProveedor, valoresIniciales, type Valores } from './validacionProveedor'

function valores(cambios: Partial<Valores> = {}): Valores {
  return { nombre_comercial: 'Ferretería El Clavo', ruc: '', telefono: '', correo: '', direccion: '', ...cambios }
}

describe('validarProveedor', () => {
  it('solo el nombre comercial es obligatorio', () => {
    expect(validarProveedor(valores())).toEqual({})
    expect(validarProveedor(valores({ nombre_comercial: '   ' }))).toEqual({
      nombre_comercial: 'Escribe el nombre comercial.',
    })
  })

  it('respeta los límites de longitud del backend', () => {
    expect(
      validarProveedor(
        valores({
          nombre_comercial: 'N'.repeat(201),
          ruc: 'R'.repeat(31),
          telefono: '6'.repeat(31),
          direccion: 'D'.repeat(501),
        }),
      ),
    ).toEqual({
      nombre_comercial: 'Admite como máximo 200 caracteres.',
      ruc: 'Admite como máximo 30 caracteres.',
      telefono: 'Admite como máximo 30 caracteres.',
      direccion: 'Admite como máximo 500 caracteres.',
    })
    expect(
      validarProveedor(
        valores({ nombre_comercial: 'N'.repeat(200), ruc: 'R'.repeat(30), telefono: '6'.repeat(30), direccion: 'D'.repeat(500) }),
      ),
    ).toEqual({})
  })

  it.each(['ventas', 'ventas@', 'ventas@proveedor', 'ventas@proveedor.c', 'ven tas@proveedor.com', 'a@b@c.com'])(
    'rechaza el correo inválido %s',
    (correo) => {
      expect(validarProveedor(valores({ correo })).correo).toBe(
        'Escribe un correo válido, por ejemplo ventas@proveedor.com.',
      )
    },
  )

  it('acepta un correo válido o vacío', () => {
    expect(validarProveedor(valores({ correo: 'ventas@proveedor.com' }))).toEqual({})
    expect(validarProveedor(valores({ correo: '  ventas@proveedor.com.pa ' }))).toEqual({})
    expect(validarProveedor(valores({ correo: '' }))).toEqual({})
  })
})

describe('valoresIniciales de proveedor', () => {
  it('un alta empieza vacía', () => {
    expect(valoresIniciales(null)).toEqual(valores({ nombre_comercial: '' }))
  })

  it('la edición convierte los nulos del backend en campos vacíos', () => {
    expect(valoresIniciales(proveedor({ ruc: null, telefono: null }))).toEqual({
      nombre_comercial: 'Ferretería El Clavo',
      ruc: '',
      telefono: '',
      correo: 'ventas@elclavo.test',
      direccion: 'Calle 50, Ciudad de Panamá',
    })
  })
})
