import { useState, type FormEvent } from 'react'
import { registrarMovimiento } from '../../api/inventario'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { AreaTexto, Campo, EntradaTexto } from '../../components/ui/Campo'
import { Modal } from '../../components/ui/Modal'
import { conUnidad, errorCantidad, esNegativa, normalizarDecimal, restar } from '../../lib/cantidades'
import { erroresPorCampo, mensajeDeError } from '../../lib/erroresFormulario'
import type { ProductoResumen, ResultadoMovimiento } from '../../types/inventario'
import formulario from '../proveedores/FormularioProveedor.module.css'
import estilos from './DialogoMovimiento.module.css'

export type TipoOperacion = 'SALIDA' | 'AJUSTE'

const TEXTOS: Record<TipoOperacion, { titulo: string; boton: string; campo: string; ayuda: string }> = {
  SALIDA: {
    titulo: 'Registrar salida',
    boton: 'Registrar salida',
    campo: 'Cantidad que sale',
    ayuda: 'Mercancía que sale del almacén: consumo, merma, devolución o venta fuera del sistema.',
  },
  AJUSTE: {
    titulo: 'Ajustar por conteo físico',
    boton: 'Registrar ajuste',
    campo: 'Conteo físico',
    ayuda: 'Lo que contaste en el almacén. Se registra la diferencia con las existencias del sistema.',
  },
}

interface PropsDialogoMovimiento {
  abierto: boolean
  tipo: TipoOperacion
  producto: ProductoResumen
  alCerrar: () => void
  alRegistrar: (resultado: ResultadoMovimiento) => void
}

/**
 * Salida manual o ajuste por conteo físico (RF-13, PRD §7.2): cantidad o conteo, motivo y
 * previsualización de las existencias resultantes antes de confirmar. El backend repite la
 * comprobación dentro de la transacción (RN-04) y es quien decide el nuevo estado.
 */
export function DialogoMovimiento({ abierto, tipo, producto, alCerrar, alRegistrar }: PropsDialogoMovimiento) {
  // Mientras se registra, Esc no cierra el diálogo: cerrarlo no cancelaría el movimiento.
  const [guardando, setGuardando] = useState(false)
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      bloqueado={guardando}
      titulo={TEXTOS[tipo].titulo}
      descripcion={`${producto.codigo_interno} ${producto.nombre}`}
    >
      {abierto && (
        <Contenido
          tipo={tipo}
          producto={producto}
          alCerrar={alCerrar}
          alRegistrar={alRegistrar}
          guardando={guardando}
          setGuardando={setGuardando}
        />
      )}
    </Modal>
  )
}

function Contenido({
  tipo,
  producto,
  alCerrar,
  alRegistrar,
  guardando,
  setGuardando,
}: Omit<PropsDialogoMovimiento, 'abierto'> & { guardando: boolean; setGuardando: (valor: boolean) => void }) {
  const textos = TEXTOS[tipo]
  const unidad = producto.unidad_base.abreviatura
  const [cantidad, setCantidad] = useState('')
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState<{ cantidad?: string; motivo?: string }>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)

  const formatoValido = errorCantidad(cantidad, { positiva: tipo === 'SALIDA' }) === null
  // Vista previa con decimales exactos (BigInt): salida → actuales − cantidad; ajuste → el conteo.
  const resultante = formatoValido ? (tipo === 'SALIDA' ? restar(producto.existencias, cantidad) : normalizarDecimal(cantidad)) : null
  const diferencia = resultante !== null ? restar(resultante, producto.existencias) : null
  const insuficiente = resultante !== null && esNegativa(resultante)

  const validar = () => {
    const encontrados: typeof errores = {}
    const errorNumero = errorCantidad(cantidad, { positiva: tipo === 'SALIDA' })
    if (errorNumero) encontrados.cantidad = errorNumero
    else if (insuficiente)
      encontrados.cantidad = `La salida supera las existencias registradas (${conUnidad(producto.existencias, unidad)}).`
    const texto = motivo.trim()
    if (!texto) encontrados.motivo = 'Escribe el motivo: queda en el historial del producto.'
    else if (texto.length < 3) encontrados.motivo = 'Escribe al menos 3 caracteres.'
    else if (texto.length > 500) encontrados.motivo = 'Admite como máximo 500 caracteres.'
    return encontrados
  }

  const enviarFormulario = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const encontrados = validar()
    setErrores(encontrados)
    setErrorGeneral(null)
    if (Object.keys(encontrados).length > 0) {
      evento.currentTarget.querySelector<HTMLElement>(encontrados.cantidad ? '[name="cantidad"]' : '[name="motivo"]')?.focus()
      return
    }
    setGuardando(true)
    try {
      const valor = normalizarDecimal(cantidad)
      const resultado = await registrarMovimiento(
        producto.id,
        tipo === 'SALIDA'
          ? { tipo, cantidad: valor, motivo: motivo.trim() }
          : { tipo, conteo_fisico: valor, motivo: motivo.trim() },
      )
      alRegistrar(resultado)
    } catch (error) {
      const porCampo = erroresPorCampo(error)
      setErrores({ cantidad: porCampo.cantidad ?? porCampo.conteo_fisico, motivo: porCampo.motivo })
      setErrorGeneral(mensajeDeError(error))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form className={formulario.formulario} onSubmit={enviarFormulario} noValidate aria-label={textos.titulo}>
      {errorGeneral && <Alerta tono="error" titulo="No se registró el movimiento">{errorGeneral}</Alerta>}
      <Campo etiqueta={`${textos.campo} (${unidad})`} ayuda={textos.ayuda} error={errores.cantidad}>
        <EntradaTexto
          name="cantidad"
          inputMode="decimal"
          autoComplete="off"
          value={cantidad}
          onChange={(e) => {
            setCantidad(e.target.value)
            setErrores((previos) => ({ ...previos, cantidad: undefined }))
          }}
          className={estilos.cifra}
          data-foco-inicial
        />
      </Campo>
      <Campo etiqueta="Motivo" error={errores.motivo}>
        <AreaTexto
          name="motivo"
          value={motivo}
          onChange={(e) => {
            setMotivo(e.target.value)
            setErrores((previos) => ({ ...previos, motivo: undefined }))
          }}
          maxLength={500}
          rows={2}
          placeholder={tipo === 'SALIDA' ? 'Por ejemplo, consumo en la obra de la calle 50' : 'Por ejemplo, conteo mensual de diciembre'}
        />
      </Campo>

      {/* Vista previa (PRD §7.2, paso 4): un renglón de kárdex con el saldo antes y después. */}
      <dl className={estilos.vistaPrevia} aria-live="polite">
        <div>
          <dt>Existencias actuales</dt>
          <dd>{conUnidad(producto.existencias, unidad)}</dd>
        </div>
        <div>
          <dt>{tipo === 'SALIDA' ? 'Sale' : 'Diferencia'}</dt>
          <dd className={insuficiente ? estilos.negativo : undefined}>
            {diferencia !== null ? conUnidad(diferencia, unidad, { conSigno: true }) : 'Sin calcular'}
          </dd>
        </div>
        <div className={estilos.resultado}>
          <dt>Existencias resultantes</dt>
          <dd className={insuficiente ? estilos.negativo : undefined}>
            {resultante === null ? 'Sin calcular' : insuficiente ? 'No alcanzan' : conUnidad(resultante, unidad)}
          </dd>
        </div>
      </dl>

      <div className={formulario.acciones}>
        <Boton variante="secundario" onClick={alCerrar} disabled={guardando}>
          Cancelar
        </Boton>
        <Boton variante="primario" type="submit" cargando={guardando}>
          {textos.boton}
        </Boton>
      </div>
    </form>
  )
}
