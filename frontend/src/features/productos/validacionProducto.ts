// Reglas y conversión del formulario de productos (RF-09 a RF-12, RF-14), iguales a
// `schemas/productos.py`. El backend las vuelve a validar (AGENTS §6).
import { errorCantidad, errorFactor, normalizarDecimal, sinCerosSobrantes } from '../../lib/cantidades'
import { erroresPorCampo, textoOpcional } from '../../lib/erroresFormulario'
import type { ProductoDetalle, ProductoEntrada } from '../../types/inventario'

export interface FilaCodigo {
  /** Clave estable de la fila en la lista (no se envía). */
  clave: number
  proveedor_id: string
  codigo: string
  factor_conversion: string
}

export interface ValoresProducto {
  codigo_interno: string
  nombre: string
  descripcion: string
  categoria_id: string
  unidad_base_id: string
  punto_reorden: string
  existencias_iniciales: string
  codigos: FilaCodigo[]
}

export type CampoSimple = Exclude<keyof ValoresProducto, 'codigos'>
export type ErroresFila = Partial<Record<'proveedor_id' | 'codigo' | 'factor_conversion', string>>
export interface ErroresProducto {
  campos: Partial<Record<CampoSimple, string>>
  codigos: Record<number, ErroresFila>
}

let siguienteClave = 1

export function filaVacia(): FilaCodigo {
  return { clave: siguienteClave++, proveedor_id: '', codigo: '', factor_conversion: '' }
}

export function valoresIniciales(producto: ProductoDetalle | null): ValoresProducto {
  return {
    codigo_interno: producto?.codigo_interno ?? '',
    nombre: producto?.nombre ?? '',
    descripcion: producto?.descripcion ?? '',
    categoria_id: producto?.categoria ? String(producto.categoria.id) : '',
    unidad_base_id: producto ? String(producto.unidad_base.id) : '',
    // Un alta empieza vacía: con un "0" ya escrito, teclear "10" deja "100" o "010".
    punto_reorden: producto ? sinCerosSobrantes(producto.punto_reorden) : '',
    existencias_iniciales: '',
    codigos:
      producto?.codigos_proveedor.map((c) => ({
        clave: siguienteClave++,
        proveedor_id: String(c.proveedor.id),
        codigo: c.codigo,
        factor_conversion: c.factor_conversion ? sinCerosSobrantes(c.factor_conversion) : '',
      })) ?? [],
  }
}

/** Reglas de `schemas/productos.py`, adelantadas en el navegador. El backend es la autoridad. */
export function validarProducto(valores: ValoresProducto, esAlta: boolean): ErroresProducto {
  const campos: ErroresProducto['campos'] = {}
  const codigo = valores.codigo_interno.trim()
  // En el alta lo asigna el sistema; solo al editar hay un código que conservar.
  if (!codigo && !esAlta) campos.codigo_interno = 'Escribe el código interno.'
  else if (codigo.length > 50) campos.codigo_interno = 'Admite como máximo 50 caracteres.'
  const nombre = valores.nombre.trim()
  if (!nombre) campos.nombre = 'Escribe el nombre del producto.'
  else if (nombre.length > 200) campos.nombre = 'Admite como máximo 200 caracteres.'
  if (valores.descripcion.trim().length > 2000) campos.descripcion = 'Admite como máximo 2000 caracteres.'
  if (!valores.unidad_base_id) campos.unidad_base_id = 'Elige la unidad en la que se cuentan las existencias.'
  const reorden = errorCantidad(valores.punto_reorden)
  if (reorden) campos.punto_reorden = reorden
  if (esAlta) {
    const iniciales = errorCantidad(valores.existencias_iniciales)
    if (iniciales) campos.existencias_iniciales = iniciales
  }

  const codigos: ErroresProducto['codigos'] = {}
  const vistos = new Set<string>()
  for (const fila of valores.codigos) {
    const errores: ErroresFila = {}
    if (!fila.proveedor_id) errores.proveedor_id = 'Elige el proveedor.'
    const texto = fila.codigo.trim()
    if (!texto) errores.codigo = 'Escribe el código del proveedor.'
    else if (texto.length > 100) errores.codigo = 'Admite como máximo 100 caracteres.'
    const factor = errorFactor(fila.factor_conversion)
    if (factor) errores.factor_conversion = factor
    const clave = `${fila.proveedor_id}|${texto.toUpperCase()}`
    if (fila.proveedor_id && texto) {
      if (vistos.has(clave)) errores.codigo = 'Este código ya está en la lista para el mismo proveedor.'
      vistos.add(clave)
    }
    if (Object.keys(errores).length > 0) codigos[fila.clave] = errores
  }
  return { campos, codigos }
}

const CAMPOS_SIMPLES: readonly CampoSimple[] = [
  'codigo_interno',
  'nombre',
  'descripcion',
  'categoria_id',
  'unidad_base_id',
  'punto_reorden',
  'existencias_iniciales',
]
const CAMPO_DE_FILA = /^codigos_proveedor\.(\d+)\.(proveedor_id|codigo|factor_conversion)$/

/**
 * Errores que devolvió el backend (422 y 409 con `errores`), puestos junto a su campo. Los de
 * `codigos_proveedor.N.campo` van a la fila N, en el mismo orden en que se enviaron.
 */
export function erroresDelServidor(error: unknown, filas: FilaCodigo[]): ErroresProducto {
  const resultado: ErroresProducto = { campos: {}, codigos: {} }
  for (const [campo, mensaje] of Object.entries(erroresPorCampo(error))) {
    const enFila = CAMPO_DE_FILA.exec(campo)
    if (enFila) {
      const fila = filas[Number(enFila[1])]
      if (fila) {
        const nombre = enFila[2] as keyof ErroresFila
        resultado.codigos[fila.clave] = { ...resultado.codigos[fila.clave], [nombre]: mensaje }
      }
    } else if ((CAMPOS_SIMPLES as readonly string[]).includes(campo)) {
      resultado.campos[campo as CampoSimple] = mensaje
    }
  }
  return resultado
}

export const sinErrores = (errores: ErroresProducto) =>
  Object.keys(errores.campos).length === 0 && Object.keys(errores.codigos).length === 0

export function aEntrada(valores: ValoresProducto): ProductoEntrada {
  return {
    codigo_interno: valores.codigo_interno.trim() || null,
    nombre: valores.nombre.trim(),
    descripcion: textoOpcional(valores.descripcion),
    categoria_id: valores.categoria_id ? Number(valores.categoria_id) : null,
    unidad_base_id: Number(valores.unidad_base_id),
    punto_reorden: normalizarDecimal(valores.punto_reorden),
    existencias_iniciales: normalizarDecimal(valores.existencias_iniciales),
    codigos_proveedor: valores.codigos.map((fila) => ({
      proveedor_id: Number(fila.proveedor_id),
      codigo: fila.codigo.trim(),
      factor_conversion: fila.factor_conversion.trim() ? normalizarDecimal(fila.factor_conversion) : null,
    })),
  }
}
