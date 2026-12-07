"""Regla de dependencias entre capas del backend (AGENTS §3, skill architecture-patterns).

Las dependencias apuntan hacia dentro: api → services → (repositories) → models → db.
Se analiza el código fuente con `ast`, sin importar módulos ni usar la base de datos."""

import ast
from pathlib import Path

import pytest

RAIZ_APP = Path(__file__).resolve().parent.parent / "app"

# capa → prefijos de import prohibidos
PROHIBIDOS: dict[str, tuple[str, ...]] = {
    # Las reglas de negocio no dependen de HTTP ni de los routers.
    "services": ("fastapi", "starlette", "app.api"),
    "repositories": ("fastapi", "starlette", "app.api", "app.services", "app.schemas"),
    # Los modelos no contienen reglas ni conocen capas externas.
    "models": ("fastapi", "starlette", "pydantic", "app.api", "app.services", "app.repositories", "app.schemas"),
    "db": ("fastapi", "starlette", "app.api", "app.services", "app.repositories", "app.schemas", "app.models"),
    # Los contratos de la API no dependen de la persistencia.
    "schemas": ("fastapi", "sqlalchemy", "app.api", "app.services", "app.repositories", "app.db", "app.models"),
    "core": ("fastapi", "app.api", "app.services", "app.repositories", "app.schemas", "app.models", "app.db"),
}
# Excepción explícita: los enumerados de dominio son Python puro y los comparten todas las capas.
PERMITIDOS = ("app.models.enums",)


def _imports(archivo: Path) -> set[str]:
    arbol = ast.parse(archivo.read_text(encoding="utf-8"))
    modulos: set[str] = set()
    for nodo in ast.walk(arbol):
        if isinstance(nodo, ast.Import):
            modulos.update(alias.name for alias in nodo.names)
        elif isinstance(nodo, ast.ImportFrom) and nodo.module and nodo.level == 0:
            modulos.add(nodo.module)
    return modulos


def _viola(modulo: str, prohibidos: tuple[str, ...]) -> bool:
    if modulo.startswith(PERMITIDOS):
        return False
    return any(modulo == p or modulo.startswith(p + ".") for p in prohibidos)


@pytest.mark.parametrize("capa", sorted(PROHIBIDOS))
def test_capa_respeta_la_regla_de_dependencias(capa: str) -> None:
    violaciones = [
        f"{archivo.relative_to(RAIZ_APP)} importa {modulo}"
        for archivo in sorted((RAIZ_APP / capa).rglob("*.py"))
        for modulo in sorted(_imports(archivo))
        if _viola(modulo, PROHIBIDOS[capa])
    ]
    assert not violaciones, "\n".join(violaciones)


def test_enumerados_de_dominio_sin_dependencias_de_frameworks() -> None:
    externos = {m for m in _imports(RAIZ_APP / "models" / "enums.py") if m not in {"enum"}}
    assert not externos, f"models/enums.py debe ser Python puro; importa {externos}"
