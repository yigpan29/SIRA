from fastapi import APIRouter, Depends

from app.api.dependencias import requerir_sesion
from app.api.v1 import (
    alertas,
    auditoria,
    catalogos,
    dashboard,
    entradas,
    facturas,
    productos,
    proveedores,
    reportes,
    salud,
    sesion,
)

router = APIRouter(prefix="/api/v1")

# Públicos: healthcheck de Docker / estado de servicios, e inicio de sesión.
router.include_router(salud.router)
router.include_router(sesion.router_publico)

# Privados (RF-02): todo router nuevo se incluye aquí y exige sesión válida.
privado = APIRouter(dependencies=[Depends(requerir_sesion)])
privado.include_router(sesion.router_privado)
privado.include_router(productos.router)
privado.include_router(catalogos.router)
privado.include_router(proveedores.router)
privado.include_router(entradas.router)
privado.include_router(facturas.router)
privado.include_router(dashboard.router)
privado.include_router(alertas.router)
privado.include_router(reportes.router)
privado.include_router(auditoria.router)
router.include_router(privado)
