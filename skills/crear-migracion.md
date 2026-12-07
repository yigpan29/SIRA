# Skill: crear una migración de base de datos

Úsala cada vez que cambie la estructura de la base de datos (AGENTS §2: "toda la estructura nace de una migración versionada").

## Requisitos

- Servicio `db` en ejecución: `docker compose up -d db`.
- Entorno virtual del backend con `requirements-dev.txt` instalado.

## Pasos

1. **Modificar el modelo** en `backend/app/models/<entidad>.py`:
   - Nombres de tabla y columnas en español y `snake_case`.
   - Cantidades e importes con los tipos de `app/db/base.py` (`Cantidad`, `CostoUnitario`, `Importe`, `FactorConversion`). Nunca `Float`.
   - Restricciones de negocio en el motor: `CheckConstraint(..., name="descripcion_corta")`, `UniqueConstraint`, `ForeignKey`. La convención de nombres añade el prefijo `ck_<tabla>_` automáticamente.
   - Dominios cerrados con `columna_enum(...)` de `app/models/enums.py`.
   - Si es una entidad nueva, impórtala en `app/models/__init__.py`.

2. **Generar la migración** desde `backend/` (PowerShell):

   ```powershell
   $env:DATABASE_URL = "postgresql+psycopg://sira:<contraseña>@127.0.0.1:5433/sira"; .\.venv\Scripts\alembic upgrade head; .\.venv\Scripts\alembic revision --autogenerate -m "descripcion breve en español"
   ```

3. **Revisar el archivo generado** en `app/migrations/versions/`. Autogenerate no detecta todo: renombrados de columnas (los ve como borrar y crear), cambios de `CHECK` existentes y datos que haya que migrar. Ajusta a mano y comprueba que `downgrade()` revierte exactamente `upgrade()`.

4. **Probar**:

   ```powershell
   $env:TEST_DATABASE_URL = "postgresql+psycopg://sira:<contraseña>@127.0.0.1:5433/sira_test"; .\.venv\Scripts\python -m pytest
   ```

   `test_modelos_y_migraciones_no_tienen_diferencias` falla si el modelo y las migraciones no coinciden; `test_downgrade_y_upgrade_completos` comprueba el ciclo completo. Añade en `tests/test_restricciones.py` una prueba por cada restricción nueva, que demuestre que PostgreSQL rechaza el dato inválido.

5. **Aplicar en Docker**: `docker compose up -d --build backend`. El contenedor ejecuta `alembic upgrade head` al arrancar.

6. **Documentar** el cambio en `specs/data-model.md` y `CHANGELOG.md`.

## No hacer

- Editar una migración ya integrada en `main`: crea una nueva.
- Poner credenciales en `alembic.ini`: la URL siempre llega por variable de entorno.
- Ejecutar las pruebas contra la base de desarrollo: el `conftest` exige que el nombre termine en `_test`, porque las pruebas hacen `downgrade base`.
