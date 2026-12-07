"""Punto de entrada de la API de SIRA."""

from fastapi import FastAPI

from app.api.v1.router import router as router_v1

app = FastAPI(
    title="SIRA — API",
    description="Sistema de Inventario y Registro Automatizado",
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
app.include_router(router_v1)
