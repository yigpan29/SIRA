from fastapi import APIRouter

from app.api.v1 import salud

router = APIRouter(prefix="/api/v1")
router.include_router(salud.router)
