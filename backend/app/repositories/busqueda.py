"""Búsqueda de texto en los listados (RF-16, RF-18)."""

# Carácter de escape de los patrones ILIKE.
ESCAPE = "\\"


def patron_contiene(texto: str) -> str:
    """Patrón `ILIKE` que busca `texto` literal en cualquier parte del campo.

    `%`, `_` y la barra invertida se escapan: quien busca "50%" o "P_01" encuentra
    exactamente eso, no cualquier código. Se usa con `ilike(patron, escape=ESCAPE)`."""
    escapado = (
        texto.replace(ESCAPE, ESCAPE * 2).replace("%", ESCAPE + "%").replace("_", ESCAPE + "_")
    )
    return f"%{escapado}%"
