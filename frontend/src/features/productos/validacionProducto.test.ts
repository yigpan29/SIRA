import { describe, expect, it } from 'vitest'
import { ErrorApi } from '../../api/cliente'
import { productoDetalle } from '../../test/datosInventario'
import {
  aEntrada,
  erroresDelServidor,
  filaVacia,
  sinErrores,
  validarProducto,
  valoresIniciales,
  type FilaCodigo,
  type ValoresProducto,
} from './validacionProducto'

function valores(cambios: Partial<ValoresProducto> = {}): ValoresProducto {
  return {
    codigo_interno: 'CEM-001',
    nombre: 'Cemento gris',
    descripcion: '',
    categoria_id: '',
    unidad_base_id: '2',
    punto_reorden: '10',
    existencias_iniciales: '21',
    codigos: [],
    ...cambios,
  }
}

function fila(cambios: Partial<FilaCodigo>): FilaCodigo {
  return { ...filaVacia(), ...cambios }
}

describe('validarProducto', () => {
  it('unos datos completos no tienen errores', () => {
    expect(sinErrores(validarProducto(valores(), true))).toBe(true)
  })

  it('en el alta no pide código interno, que lo asigna el sistema', () => {
    expect(sinErrores(validarProducto(valores({ codigo_interno: '' }), true))).toBe(true)
    expect(aEntrada(valores({ codigo_interno: '  ' })).codigo_interno).toBeNull()
  })

  it('exige nombre y unidad base, y al editar también el código interno', () => {
    const { campos } = validarProducto(valores({ codigo_interno: '  ', nombre: '', unidad_base_id: '' }), false)
    expect(campos.codigo_interno).toBe('Escribe el código interno.')
    expect(campos.nombre).toBe('Escribe el nombre del producto.')
    expect(campos.unidad_base_id).toBe('Elige la unidad en la que se cuentan las existencias.')
  })

  it('respeta los límites de longitud del backend', () => {
    const { campos } = validarProducto(
      valores({ codigo_interno: 'C'.repeat(51), nombre: 'N'.repeat(201), descripcion: 'D'.repeat(2001) }),
      true,
    )
    expect(campos.codigo_interno).toBe('Admite como máximo 50 caracteres.')
    expect(campos.nombre).toBe('Admite como máximo 200 caracteres.')
    expect(campos.descripcion).toBe('Admite como máximo 2000 caracteres.')

    const enElLimite = validarProducto(
      valores({ codigo_interno: 'C'.repeat(50), nombre: 'N'.repeat(200), descripcion: 'D'.repeat(2000) }),
      true,
    )
    expect(sinErrores(enElLimite)).toBe(true)
  })

  it('rechaza cantidades inválidas en el punto de reorden y las existencias iniciales', () => {
    const { campos } = validarProducto(valores({ punto_reorden: '-1', existencias_iniciales: '1.23456' }), true)
    expect(campos.punto_reorden).toBe('No puede ser negativa.')
    expect(campos.existencias_iniciales).toBe('Admite hasta 10 cifras enteras y 4 decimales.')

    const letras = validarProducto(valores({ punto_reorden: 'diez', existencias_iniciales: '' }), true)
    expect(letras.campos.punto_reorden).toBe('Escribe un número, por ejemplo 12 o 12.5.')
    expect(letras.campos.existencias_iniciales).toBe('Este dato es obligatorio.')
  })

  it('en la edición no valida las existencias iniciales (no se editan, RN-02)', () => {
    const { campos } = validarProducto(valores({ existencias_iniciales: 'no aplica' }), false)
    expect(campos.existencias_iniciales).toBeUndefined()
  })

  it('valida cada código de proveedor: proveedor, código, longitud y factor', () => {
    const sinProveedor = fila({ proveedor_id: '', codigo: '' })
    const largo = fila({ proveedor_id: '7', codigo: 'X'.repeat(101) })
    const factorMalo = fila({ proveedor_id: '7', codigo: 'A1', factor_conversion: '0' })
    const { codigos } = validarProducto(valores({ codigos: [sinProveedor, largo, factorMalo] }), true)
    expect(codigos[sinProveedor.clave]).toEqual({
      proveedor_id: 'Elige el proveedor.',
      codigo: 'Escribe el código del proveedor.',
    })
    expect(codigos[largo.clave]).toEqual({ codigo: 'Admite como máximo 100 caracteres.' })
    expect(codigos[factorMalo.clave]).toEqual({ factor_conversion: 'Debe ser mayor que 0.' })
  })

  it('rechaza un código repetido para el mismo proveedor sin distinguir mayúsculas', () => {
    const primera = fila({ proveedor_id: '7', codigo: 'fc-cem42' })
    const repetida = fila({ proveedor_id: '7', codigo: ' FC-CEM42 ' })
    const { codigos } = validarProducto(valores({ codigos: [primera, repetida] }), true)
    expect(codigos[primera.clave]).toBeUndefined()
    expect(codigos[repetida.clave]).toEqual({ codigo: 'Este código ya está en la lista para el mismo proveedor.' })
  })

  it('el mismo código con otro proveedor sí se permite', () => {
    const resultado = validarProducto(
      valores({ codigos: [fila({ proveedor_id: '7', codigo: 'A1' }), fila({ proveedor_id: '8', codigo: 'a1' })] }),
      true,
    )
    expect(sinErrores(resultado)).toBe(true)
  })
})

describe('aEntrada y valoresIniciales', () => {
  it('convierte el formulario al cuerpo de POST /productos con decimales como texto', () => {
    const entrada = aEntrada(
      valores({
        codigo_interno: ' cem-001 ',
        descripcion: '   ',
        categoria_id: '1',
        punto_reorden: ' 5.5 ',
        existencias_iniciales: '21.25',
        codigos: [
          fila({ proveedor_id: '7', codigo: ' fc-1 ', factor_conversion: '0.5' }),
          fila({ proveedor_id: '8', codigo: 'B2', factor_conversion: '' }),
        ],
      }),
    )
    expect(entrada).toEqual({
      codigo_interno: 'cem-001',
      nombre: 'Cemento gris',
      descripcion: null,
      categoria_id: 1,
      unidad_base_id: 2,
      punto_reorden: '5.5',
      existencias_iniciales: '21.25',
      codigos_proveedor: [
        { proveedor_id: 7, codigo: 'fc-1', factor_conversion: '0.5' },
        { proveedor_id: 8, codigo: 'B2', factor_conversion: null },
      ],
    })
    expect(typeof entrada.punto_reorden).toBe('string')
  })

  it('carga un producto del backend sin ceros sobrantes', () => {
    const producto = productoDetalle({ punto_reorden: '10.0000' })
    const iniciales = valoresIniciales(producto)
    expect(iniciales.punto_reorden).toBe('10')
    expect(iniciales.unidad_base_id).toBe('2')
    expect(iniciales.categoria_id).toBe('1')
    expect(iniciales.codigos).toHaveLength(1)
    expect(iniciales.codigos[0]).toMatchObject({ proveedor_id: '7', codigo: 'FC-CEM42', factor_conversion: '1' })
  })

  it('un alta empieza vacía, también el reorden y las existencias (sin un 0 previo que se sume al teclear)', () => {
    expect(valoresIniciales(null)).toMatchObject({
      codigo_interno: '',
      unidad_base_id: '',
      punto_reorden: '',
      existencias_iniciales: '',
      codigos: [],
    })
  })
})

describe('erroresDelServidor', () => {
  it('pone el 409 del código interno junto a su campo', () => {
    const mensaje = 'Ya existe un producto con el código interno «CEM-001».'
    const error = new ErrorApi(mensaje, 409, { detalle: mensaje, errores: [{ campo: 'codigo_interno', mensaje }] })
    expect(erroresDelServidor(error, [])).toEqual({ campos: { codigo_interno: mensaje }, codigos: {} })
  })

  it('reparte los errores de codigos_proveedor.N por fila, según el orden enviado', () => {
    const primera = fila({ proveedor_id: '7', codigo: 'A' })
    const segunda = fila({ proveedor_id: '8', codigo: 'B' })
    const error = new ErrorApi('Revisa los datos enviados.', 422, {
      errores: [
        { campo: 'codigos_proveedor.1.codigo', mensaje: 'Escribe al menos 1 carácter.' },
        { campo: 'codigos_proveedor.1.factor_conversion', mensaje: 'Debe ser mayor que 0.' },
        { campo: 'codigos_proveedor.5.codigo', mensaje: 'Fila que no existe' },
        { campo: 'campo_desconocido', mensaje: 'Se ignora' },
      ],
    })
    expect(erroresDelServidor(error, [primera, segunda])).toEqual({
      campos: {},
      codigos: { [segunda.clave]: { codigo: 'Escribe al menos 1 carácter.', factor_conversion: 'Debe ser mayor que 0.' } },
    })
  })

  it('un error que no es de la API no deja errores de campo', () => {
    expect(erroresDelServidor(new Error('red'), [])).toEqual({ campos: {}, codigos: {} })
  })
})
