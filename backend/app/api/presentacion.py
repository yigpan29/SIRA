"""Traducción de valores calculados por los servicios a los contratos de la API.

Los contratos (`app.schemas`) no pueden importar servicios y los servicios no pueden
importar contratos: la regla de dependencias lo prohíbe en las dos direcciones
(`tests/test_arquitectura.py`, AGENTS §3). La capa de API es la que ve a ambas, así que es
aquí donde una `Variacion` se convierte en `VariacionSalida`, **una sola vez** para todas
las pantallas que la muestran: la revisión de una entrada (RF-32), el comparador de un
producto y el historial de costos (RF-40, RF-43).
"""

from app.schemas.entradas import VariacionSalida
from app.services.costos import Variacion


def variacion_salida(variacion: Variacion) -> VariacionSalida:
    """Lo que calculó `services/costos`, tal cual. Aquí no se recalcula nada (RN-13)."""
    return VariacionSalida(
        costo_anterior=variacion.costo_anterior,
        costo_nuevo=variacion.costo_nuevo,
        diferencia=variacion.diferencia,
        porcentaje=variacion.porcentaje,
        sentido=variacion.sentido,
    )
