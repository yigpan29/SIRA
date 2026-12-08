from fastapi import APIRouter, Depends

from app.api.dependencias import requerir_sesion
from app.api.v1 import salud, sesion

router = APIRouter(prefix="/api/v1")

# Públicos: healthcheck de Docker / estado de servicios, e inicio de sesión.
router.include_router(salud.router)
router.include_router(sesion.router_publico)

# Privados (RF-02): todo router nuevo se incluye aquí y exige sesión válida.
privado = APIRouter(dependencies=[Depends(requerir_sesion)])
privado.include_router(sesion.router_privado)
router.include_router(privado)
