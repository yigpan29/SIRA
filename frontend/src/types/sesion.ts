// Refleja los esquemas Pydantic de autenticación del backend (specs/api.md, issue 03).

/** Cuerpo de POST /api/v1/sesion (`CredencialesEntrada`). */
export interface CredencialesEntrada {
  identificador: string
  contrasena: string
}

/** Respuesta de POST y GET /api/v1/sesion (`SesionSalida`). */
export interface SesionSalida {
  identificador: string
  /** Límite absoluto de la sesión (ISO 8601, UTC). */
  expira_en: string
  /** Se envía en la cabecera `X-CSRF-Token` de las peticiones que modifican datos. */
  token_csrf: string
}
