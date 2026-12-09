import { useState } from 'react'
import { Link } from 'react-router'
import { CircleCheck, CircleSlash, PackageCheck, TriangleAlert } from 'lucide-react'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { DialogoConfirmacion } from '../../components/ui/DialogoConfirmacion'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { conUnidad, formatearCantidad, formatearImporte } from '../../lib/cantidades'
import type { EntradaDetalle, ResultadoConfirmacion } from '../../types/entradas'
import { InsigniaVariacion } from './InsigniasEntrada'
import estilos from './PanelConfirmacion.module.css'

/**
 * Confirmar o cancelar la entrada (RF-33, RF-34).
 *
 * La lista de requisitos es la del backend, no una validación paralela del navegador: el
 * botón se bloquea con `puede_confirmarse` y el servidor vuelve a comprobarlo todo al
 * recibir la petición (AGENTS §6). Así nunca se ofrece confirmar algo que el servidor
 * va a rechazar, ni se bloquea algo que sí aceptaría.
 */
export function PanelConfirmacion({
  entrada,
  alConfirmar,
  alCancelar,
}: {
  entrada: EntradaDetalle
  alConfirmar: () => Promise<void>
  alCancelar: (motivo: string) => Promise<void>
}) {
  const [confirmando, setConfirmando] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const incluidas = entrada.lineas.filter((linea) => linea.incluido)
  const generales = entrada.requisitos.filter((requisito) => requisito.linea_id === null)
  const ordenesPendientes = entrada.lineas
    .filter((linea) => entrada.requisitos.some((requisito) => requisito.linea_id === linea.id))
    .map((linea) => linea.orden)

  return (
    <Tarjeta
      titulo="Registrar la entrada"
      descripcion="Al confirmar se suman las existencias y se registran los costos, todo en una sola operación."
    >
      {entrada.requisitos.length > 0 ? (
        <div className={estilos.requisitos}>
          <p className={estilos.tituloRequisitos}>
            <TriangleAlert aria-hidden="true" size={16} />
            {/* El número solo se dice cuando coincide con lo que se enumera: con las
                líneas resumidas, «faltan 16 datos» sobre dos puntos desconcierta. */}
            {ordenesPendientes.length > 0
              ? 'Faltan datos para poder confirmar:'
              : generales.length === 1
                ? 'Falta un dato para poder confirmar:'
                : `Faltan ${generales.length} datos para poder confirmar:`}
          </p>
          <ul className={estilos.lista}>
            {/* Los de la entrada, uno a uno. El mensaje del backend ya se explica solo. */}
            {generales.map((requisito) => (
              <li key={requisito.mensaje}>{requisito.mensaje}</li>
            ))}
            {/* Los de las líneas se resumen: una factura de quince líneas recién leída
                produciría una lista de cuarenta puntos, y cada línea ya enseña sus propios
                huecos en su tarjeta. */}
            {ordenesPendientes.length > 0 && (
              <li>
                {ordenesPendientes.length === 1
                  ? `Completa los datos de la línea ${ordenesPendientes[0]}.`
                  : `Completa los datos de ${ordenesPendientes.length} líneas: ${listar(ordenesPendientes)}.`}
              </li>
            )}
          </ul>
        </div>
      ) : (
        <p className={estilos.listo}>
          <CircleCheck aria-hidden="true" size={16} />
          {incluidas.length === 1
            ? 'Hay 1 línea lista para entrar al inventario.'
            : `Hay ${incluidas.length} líneas listas para entrar al inventario.`}{' '}
          Revisa las cifras de cada línea antes de confirmar.
        </p>
      )}

      <div className={estilos.acciones}>
        <Boton
          variante="primario"
          icono={<PackageCheck aria-hidden="true" size={16} />}
          noDisponible={!entrada.puede_confirmarse}
          onClick={() => setConfirmando(true)}
        >
          Confirmar la entrada
        </Boton>
        <Boton
          variante="peligro"
          icono={<CircleSlash aria-hidden="true" size={16} />}
          onClick={() => setCancelando(true)}
        >
          Cancelar la entrada
        </Boton>
      </div>

      <DialogoConfirmacion
        abierto={confirmando}
        titulo="Confirmar la entrada"
        tono="peligro"
        textoConfirmar="Confirmar y registrar"
        descripcion={
          <>
            Entrarán al inventario{' '}
            <strong>{incluidas.length === 1 ? '1 línea' : `${incluidas.length} líneas`}</strong> y se
            registrará el costo de cada producto. Las existencias se actualizan en el momento y la
            operación queda en la auditoría. Después ya no se podrá editar esta entrada.
          </>
        }
        alConfirmar={async () => {
          await alConfirmar()
          setConfirmando(false)
        }}
        alCancelar={() => setConfirmando(false)}
      />

      <DialogoCancelacion
        abierto={cancelando}
        alCerrar={() => setCancelando(false)}
        alCancelarEntrada={alCancelar}
      />
    </Tarjeta>
  )
}

/** Cancelar deja el documento registrado como cancelado y no toca el inventario (RF-34). */
function DialogoCancelacion({
  abierto,
  alCerrar,
  alCancelarEntrada,
}: {
  abierto: boolean
  alCerrar: () => void
  alCancelarEntrada: (motivo: string) => Promise<void>
}) {
  const [motivo, setMotivo] = useState('')
  return (
    <DialogoConfirmacion
      abierto={abierto}
      titulo="Cancelar la entrada"
      tono="peligro"
      textoConfirmar="Cancelar la entrada"
      descripcion={
        <>
          <p className={estilos.explicacion}>
            La entrada se descarta sin tocar el inventario ni los costos. El documento se conserva
            como cancelado, y su número vuelve a quedar libre.
          </p>
          <label className={estilos.etiquetaMotivo} htmlFor="motivo-cancelacion">
            Motivo (opcional)
          </label>
          <input
            id="motivo-cancelacion"
            className={estilos.entradaMotivo}
            value={motivo}
            maxLength={500}
            placeholder="Por ejemplo: la mercancía no llegó"
            onChange={(evento) => setMotivo(evento.target.value)}
          />
        </>
      }
      alConfirmar={async () => {
        await alCancelarEntrada(motivo.trim())
        setMotivo('')
        alCerrar()
      }}
      alCancelar={() => {
        setMotivo('')
        alCerrar()
      }}
    />
  )
}

/**
 * Qué hizo la confirmación (RF-33): cuánto entró de cada producto, a qué costo quedó y
 * qué se dio de alta. Se muestra una vez, justo después de registrar.
 */
export function ResumenConfirmacion({
  resultado,
  entrada,
}: {
  resultado: ResultadoConfirmacion
  entrada: EntradaDetalle
}) {
  const moneda = entrada.factura?.moneda ?? null
  const altas = [
    resultado.proveedor_creado_id !== null ? 'un proveedor nuevo' : null,
    resultado.productos_creados === 1
      ? 'un producto nuevo'
      : resultado.productos_creados > 1
        ? `${resultado.productos_creados} productos nuevos`
        : null,
  ].filter(Boolean)

  return (
    <Alerta
      tono="exito"
      titulo="Entrada registrada"
      accion={
        entrada.factura ? <Link to={`/facturas/${entrada.factura.id}`}>Ver la factura</Link> : null
      }
    >
      <p className={estilos.resumen}>
        Las existencias ya están actualizadas
        {altas.length > 0 ? ` y se registró ${altas.join(' y ')}` : ''}.
      </p>
      <ul className={estilos.aplicadas}>
        {resultado.lineas.map((aplicada) => {
          const linea = entrada.lineas.find((l) => l.id === aplicada.linea_id)
          const unidad = linea?.producto?.unidad_base.abreviatura ?? null
          return (
            <li key={aplicada.linea_id}>
              <strong>
                {linea?.producto
                  ? `${linea.producto.codigo_interno} · ${linea.producto.nombre}`
                  : `Línea ${linea?.orden ?? aplicada.linea_id}`}
              </strong>
              <span>
                {unidad
                  ? conUnidad(aplicada.cantidad_base, unidad, { conSigno: true })
                  : formatearCantidad(aplicada.cantidad_base, { conSigno: true })}{' '}
                · existencias {formatearCantidad(aplicada.existencias_anterior)} →{' '}
                {formatearCantidad(aplicada.existencias_posterior)} · costo{' '}
                {formatearImporte(aplicada.costo_neto, moneda)}
              </span>
              <InsigniaVariacion variacion={aplicada.variacion} />
            </li>
          )
        })}
      </ul>
    </Alerta>
  )
}

/** «1, 2 y 3»: la enumeración en español lleva «y» antes del último. */
function listar(numeros: number[]): string {
  if (numeros.length <= 1) return numeros.join('')
  return `${numeros.slice(0, -1).join(', ')} y ${numeros[numeros.length - 1]}`
}
