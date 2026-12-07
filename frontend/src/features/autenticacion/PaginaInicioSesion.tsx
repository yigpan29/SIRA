import { useId, useRef, useState, type FormEvent } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { Navigate, useLocation } from 'react-router'
import { ErrorApi } from '../../api/cliente'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { EstadoServicios } from '../../components/layout/EstadoServicios'
import { Campo, EntradaTexto } from '../../components/ui/Campo'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { useSesion } from './contextoSesion'
import { destinoTrasSesion, leerDesde } from './destinoTrasSesion'
import estilos from './PaginaInicioSesion.module.css'

// Límites del contrato `CredencialesEntrada` (specs/api.md).
const MAXIMO_IDENTIFICADOR = 100
const MAXIMO_CONTRASENA = 256

interface ErroresFormulario {
  identificador?: string
  contrasena?: string
}

function validar(identificador: string, contrasena: string): ErroresFormulario {
  const errores: ErroresFormulario = {}
  // El backend recorta los espacios del usuario, pero no los de la contraseña.
  if (identificador.trim() === '') errores.identificador = 'Ingresa tu usuario.'
  if (contrasena === '') errores.contrasena = 'Ingresa tu contraseña.'
  return errores
}

function mensajeDeError(error: unknown): string {
  if (!(error instanceof ErrorApi)) return 'Ocurrió un error inesperado. Inténtalo de nuevo.'
  switch (error.estadoHttp) {
    case null:
      return 'No se pudo conectar con el servidor.'
    case 401:
      // Mismo mensaje si el usuario no existe o la contraseña no coincide (no revela cuál).
      return error.detalle ?? 'Usuario o contraseña incorrectos.'
    case 429:
      return error.detalle ?? 'Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.'
    case 422:
      return error.detalle ?? 'Revisa los datos enviados.'
    default:
      return error.detalle ?? 'El servidor respondió con un error. Inténtalo de nuevo en unos momentos.'
  }
}

/** Errores por campo que el backend devuelve en un 422. */
function erroresDeCampo(error: unknown): ErroresFormulario {
  if (!(error instanceof ErrorApi) || error.estadoHttp !== 422) return {}
  const errores: ErroresFormulario = {}
  for (const { campo, mensaje } of error.errores) {
    if (campo === 'identificador' || campo === 'contrasena') errores[campo] ??= mensaje
  }
  return errores
}

/** Inicio de sesión (RF-01). Va fuera del layout principal. */
export function PaginaInicioSesion() {
  useTituloDocumento('Iniciar sesión')
  const { estado, iniciar } = useSesion()
  const ubicacion = useLocation()
  const destino = destinoTrasSesion(leerDesde(ubicacion.state))
  const idTitulo = useId()

  const [identificador, setIdentificador] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [errores, setErrores] = useState<ErroresFormulario>({})
  const [errorServidor, setErrorServidor] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [claveVisible, setClaveVisible] = useState(false)
  const campoIdentificador = useRef<HTMLInputElement>(null)
  const campoContrasena = useRef<HTMLInputElement>(null)

  // Con sesión (ya la había o se acaba de iniciar) se sale de esta página.
  if (estado.fase === 'autenticada') return <Navigate to={destino} replace />

  if (estado.fase === 'verificando') {
    return (
      <main className={estilos.cargando}>
        <IndicadorCarga texto="Verificando sesión…" />
      </main>
    )
  }

  const enfocarPrimerError = (nuevos: ErroresFormulario) => {
    if (nuevos.identificador) campoIdentificador.current?.focus()
    else if (nuevos.contrasena) campoContrasena.current?.focus()
  }

  const alEnviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (enviando) return
    const nuevos = validar(identificador, contrasena)
    setErrores(nuevos)
    if (nuevos.identificador || nuevos.contrasena) {
      enfocarPrimerError(nuevos)
      return
    }
    setErrorServidor(null)
    setEnviando(true)
    try {
      await iniciar(identificador.trim(), contrasena)
      // Con la sesión iniciada, el siguiente renderizado redirige al destino.
    } catch (error) {
      setErrorServidor(mensajeDeError(error))
      const delServidor = erroresDeCampo(error)
      setErrores(delServidor)
      enfocarPrimerError(delServidor)
      setEnviando(false)
    }
  }

  const motivo = estado.fase === 'anonima' ? estado.motivo : null

  return (
    <main className={estilos.pagina}>
      {/* Columna de tinta: la misma del menú lateral, con una sola pestaña unida a la hoja. */}
      <div className={estilos.columna}>
        <p className={estilos.marca}>
          <span className={estilos.nombre}>SIRA</span>
          <span className={estilos.lema}>Inventario y registro</span>
        </p>
        <p className={estilos.resumen}>
          Registra facturas de compra, controla existencias y sigue el costo de cada producto.
        </p>
        <div className={estilos.pestana} aria-hidden="true">
          <LockKeyhole size={20} strokeWidth={1.75} />
          <span>Iniciar sesión</span>
        </div>
        <div className={estilos.pie}>
          <EstadoServicios />
        </div>
      </div>

      <div className={estilos.hoja}>
        <div className={estilos.contenido}>
          <h1 id={idTitulo} className={estilos.titulo}>
            Iniciar sesión
          </h1>
          <p className={estilos.descripcion}>Usa la cuenta administrativa de SIRA.</p>

          {errorServidor ? (
            <Alerta tono="error" titulo={errorServidor} />
          ) : motivo === 'expirada' ? (
            <Alerta tono="info" titulo="Tu sesión expiró. Inicia sesión de nuevo." />
          ) : motivo === 'cerrada' ? (
            <Alerta tono="info" titulo="Cerraste sesión." />
          ) : null}

        <form className={estilos.formulario} aria-labelledby={idTitulo} noValidate onSubmit={alEnviar}>
          <Campo etiqueta="Usuario" error={errores.identificador}>
            <EntradaTexto
              ref={campoIdentificador}
              name="identificador"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={MAXIMO_IDENTIFICADOR}
              value={identificador}
              onChange={(evento) => {
                setIdentificador(evento.target.value)
                if (errores.identificador && evento.target.value.trim() !== '') {
                  setErrores((previos) => ({ ...previos, identificador: undefined }))
                }
              }}
            />
          </Campo>
          <Campo etiqueta="Contraseña" error={errores.contrasena}>
            <div className={estilos.campoClave}>
            <EntradaTexto
              ref={campoContrasena}
              name="contrasena"
              type={claveVisible ? 'text' : 'password'}
              autoComplete="current-password"
              required
              maxLength={MAXIMO_CONTRASENA}
              value={contrasena}
              onChange={(evento) => {
                setContrasena(evento.target.value)
                if (errores.contrasena && evento.target.value !== '') {
                  setErrores((previos) => ({ ...previos, contrasena: undefined }))
                }
              }}
            />
            <BotonIcono
              etiqueta={claveVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              icono={claveVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              ladoTooltip="abajoFin"
              className={estilos.verClave}
              onClick={() => setClaveVisible((visible) => !visible)}
            />
            </div>
          </Campo>
          <Boton type="submit" variante="primario" cargando={enviando} className={estilos.enviar}>
            Iniciar sesión
          </Boton>
        </form>
        </div>
      </div>
    </main>
  )
}
