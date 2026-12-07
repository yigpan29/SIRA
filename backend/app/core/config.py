"""Configuración del backend leída exclusivamente de variables de entorno (AGENTS §7)."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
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
