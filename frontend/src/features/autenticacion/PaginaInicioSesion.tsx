import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Eye, EyeOff, TriangleAlert } from 'lucide-react'
import { Navigate, useLocation } from 'react-router'
import { ErrorApi } from '../../api/cliente'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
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

/**
 * Inicio de sesión (RF-01). Se muestra en el panel de papel de LayoutAutenticacion (ventana
 * completa, sin menú ni barra superior); el layout principal solo aparece con la sesión iniciada.
 */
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
  const [mayusculasActivas, setMayusculasActivas] = useState(false)
  const campoIdentificador = useRef<HTMLInputElement>(null)
  const campoContrasena = useRef<HTMLInputElement>(null)

  // Con sesión (ya la había o se acaba de iniciar) se sale de esta página.
  if (estado.fase === 'autenticada') return <Navigate to={destino} replace />

  if (estado.fase === 'verificando') {
    return (
      <div className={estilos.cargando}>
        <IndicadorCarga texto="Verificando sesión…" />
      </div>
    )
  }

  const enfocarPrimerError = (nuevos: ErroresFormulario) => {
    if (nuevos.identificador) campoIdentificador.current?.focus()
    else if (nuevos.contrasena) campoContrasena.current?.focus()
  }

  // Aviso de Bloq Mayús en la contraseña: la causa más común de un 401 con la clave correcta.
  const revisarMayusculas = (evento: KeyboardEvent<HTMLInputElement>) => {
    setMayusculasActivas(evento.getModifierState('CapsLock'))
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
    <div className={estilos.contenido}>
      <div className={estilos.encabezado}>
        <h1 id={idTitulo} className={estilos.titulo}>
          Iniciar sesión
        </h1>
        <p className={estilos.descripcion}>Ingresa con la cuenta administrativa de SIRA.</p>
      </div>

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
            className={estilos.control}
            name="identificador"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            readOnly={enviando}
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
        <Campo
          etiqueta="Contraseña"
          error={errores.contrasena}
          ayuda={mayusculasActivas ? 'Bloq Mayús está activado.' : undefined}
        >
          <div className={estilos.campoClave} data-mayusculas={mayusculasActivas || undefined}>
            <EntradaTexto
              ref={campoContrasena}
              className={estilos.control}
              name="contrasena"
              type={claveVisible ? 'text' : 'password'}
              autoComplete="current-password"
              required
              readOnly={enviando}
              maxLength={MAXIMO_CONTRASENA}
              value={contrasena}
              onKeyDown={revisarMayusculas}
              onKeyUp={revisarMayusculas}
              onBlur={() => setMayusculasActivas(false)}
              onChange={(evento) => {
                setContrasena(evento.target.value)
                if (errores.contrasena && evento.target.value !== '') {
                  setErrores((previos) => ({ ...previos, contrasena: undefined }))
                }
              }}
            />
            {mayusculasActivas && <TriangleAlert className={estilos.iconoMayusculas} aria-hidden="true" size={16} />}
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

      <p className={estilos.nota}>
        Acceso restringido. Si no tienes las credenciales, solicítalas a la persona responsable del sistema.
      </p>
    </div>
  )
}
