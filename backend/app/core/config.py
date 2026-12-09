"""Configuración del backend leída exclusivamente de variables de entorno (AGENTS §7)."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, make_url


class Configuracion(BaseSettings):
    # Sin env_file: Docker Compose (o el entorno del proceso) inyecta las variables.
    model_config = SettingsConfigDict(extra="ignore")

    # Opción 1: URL completa (p. ej. pruebas). La contraseña debe ir codificada para URL.
    database_url: str | None = Field(default=None, alias="DATABASE_URL")

    # Opción 2 (Docker Compose): partes separadas; la contraseña admite cualquier carácter.
    postgres_host: str = Field(default="db", alias="POSTGRES_HOST")
    postgres_port: int = Field(default=5432, alias="POSTGRES_PORT")
    postgres_db: str = Field(default="sira", alias="POSTGRES_DB")
    postgres_user: str = Field(default="sira", alias="POSTGRES_USER")
    postgres_password: str | None = Field(default=None, alias="POSTGRES_PASSWORD")

    # Directorio privado (volumen persistente) para los archivos de factura (RNF-01, RNF-04).
    archivos_dir: Path = Field(default=Path("/var/lib/sira/archivos"), alias="ARCHIVOS_DIR")

    # Sesiones (RF-01, RNF-02; decisión de la dirección 2026-12-07).
    sesion_inactividad_minutos: int = Field(default=30, ge=1, alias="SESION_INACTIVIDAD_MINUTOS")
    sesion_duracion_maxima_horas: int = Field(default=8, ge=1, alias="SESION_DURACION_MAXIMA_HORAS")
    # Detrás de HTTPS debe ser true; en http://127.0.0.1 los navegadores no guardarían la cookie.
    sesion_cookie_segura: bool = Field(default=True, alias="SESION_COOKIE_SEGURA")

    # Límite de intentos fallidos de inicio de sesión (RNF-02).
    intentos_maximos: int = Field(default=5, ge=1, alias="INTENTOS_MAXIMOS")
    intentos_ventana_minutos: int = Field(default=15, ge=1, alias="INTENTOS_VENTANA_MINUTOS")

    # Archivos de factura (RF-19, RNF-04). Límite inicial de 20 MB, configurable.
    archivo_maximo_mb: int = Field(default=20, ge=1, le=100, alias="ARCHIVO_MAXIMO_MB")

    # Servidor MCP (RF-20). El backend es su único cliente; el frontend nunca lo alcanza.
    mcp_url: str = Field(default="http://mcp:8001/mcp", alias="MCP_URL")
    # La lectura de una factura con IA no tiene tiempo garantizado (RNF-08).
    mcp_timeout_segundos: int = Field(default=180, ge=5, le=600, alias="MCP_TIMEOUT_SEGUNDOS")

    # Cuenta administrativa preconfigurada (PRD §3). Solo la usa el sembrado al arrancar
    # (`python -m app.sembrar_cuenta`); la API nunca la lee ni la devuelve.
    admin_identificador: str | None = Field(default=None, alias="SIRA_ADMIN_IDENTIFICADOR")
    admin_contrasena: SecretStr | None = Field(default=None, alias="SIRA_ADMIN_CONTRASENA")

    @property
    def archivo_maximo_bytes(self) -> int:
        return self.archivo_maximo_mb * 1024 * 1024

    @property
    def url_base_datos(self) -> URL:
        if self.database_url:
            return make_url(self.database_url)
        if self.postgres_password is None:
            raise RuntimeError("Defina DATABASE_URL o POSTGRES_PASSWORD.")
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password,
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        )


@lru_cache
def obtener_configuracion() -> Configuracion:
    return Configuracion()
