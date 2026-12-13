from fastapi import APIRouter, Depends

from app.api.dependencias import requerir_sesion
from app.api.v1 import catalogos, entradas, facturas, productos, proveedores, salud, sesion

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
router.include_router(privado)
