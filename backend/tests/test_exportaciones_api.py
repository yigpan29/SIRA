from decimal import Decimal
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from pypdf import PdfReader
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.models.producto import Producto
from tests.test_reportes_api import compra
from tests.utilidades_api import api, crear_categoria, crear_producto, crear_proveedor, crear_unidad  # noqa: F401

BASE = "/api/v1/reportes"


def archivo(api: TestClient, reporte: str, formato: str, **filtros):
    """Descarga un reporte exportado y devuelve el documento ya abierto.

    El parámetro se llama `reporte` y no `tipo` porque `tipo` es además un filtro del
    reporte de variaciones (NORMAL / PROMOCIONAL) que viaja en `**filtros`."""
    respuesta = api.get(f"{BASE}/{reporte}/exportar", params={"formato": formato, **filtros})
    assert respuesta.status_code == 200, respuesta.text[:500]
    assert respuesta.headers["cache-control"] == "no-store"
    assert respuesta.headers["content-disposition"].endswith(f'.{formato}"')
    if formato == "pdf":
        assert respuesta.headers["content-type"] == "application/pdf"
        lector = PdfReader(BytesIO(respuesta.content))
        return lector, "\n".join(p.extract_text() for p in lector.pages)
    assert "spreadsheetml.sheet" in respuesta.headers["content-type"]
    hoja = load_workbook(BytesIO(respuesta.content)).active
    return hoja, list(hoja.iter_rows(min_row=8, values_only=True))


@pytest.mark.parametrize("formato", ["pdf", "xlsx"])
def test_exporta_mas_de_cien_registros_filtrados_y_no_la_pagina_visible(api: TestClient, motor: Engine, formato: str):
    unidad = crear_unidad(api)
    categoria = crear_categoria(api, "Herramientas para exportar")
    otra = crear_categoria(api, "Fuera del filtro")
    crear_producto(api, unidad, "EXP-000", nombre='=SUM(1,2)', categoria_id=categoria, existencias_iniciales="3.1256")
    crear_producto(api, unidad, "NO-INCLUIR", nombre="Excluido del reporte", categoria_id=otra)
    with Session(motor) as bd:
        bd.add_all(Producto(codigo_interno=f"EXP-{i:03}", nombre=f"Producto de prueba {i}", categoria_id=categoria, unidad_base_id=unidad) for i in range(1, 103))
        bd.commit()
    consulta = api.get(f"{BASE}/inventario", params={"categoria_id": categoria, "por_pagina": 1, "pagina": 2}).json()
    assert len(consulta["elementos"]) == 1 and consulta["total"] == 103
    documento, filas = archivo(api, "inventario", formato, categoria_id=categoria, orden="codigo", pagina=2, por_pagina=1)
    if formato == "xlsx":
        assert len(filas) == 103
        assert filas[0][0] == "EXP-000" and filas[-1][0] == "EXP-102"
        assert documento['B8'].data_type == 's' and documento['B8'].value == '=SUM(1,2)'
        assert Decimal(str(documento['D8'].value)) == Decimal('3.1256')
        assert documento['F8'].value == 'N/D'
        assert documento['D9'].value == 0 and documento['D9'].data_type == 'n'
        assert documento.freeze_panes == 'A8'
        assert documento.auto_filter.ref == 'A7:I110'
        assert documento['D8'].number_format == '#,##0.0000'
        assert "Herramientas para exportar" in documento['A4'].value
        assert documento['G8'].value == 'USD'
    else:
        assert len(documento.pages) > 1
        assert 'EXP-000' in filas and 'EXP-102' in filas and 'NO-INCLUIR' not in filas
        assert 'Herramientas para exportar' in filas and '103 registros exportados' in filas
        for pagina in documento.pages:
            texto = pagina.extract_text()
            assert 'SIRA' in texto and 'Generado:' in texto and 'Página' in texto
            assert 'Existencias' in texto and 'Punto de' in texto


@pytest.mark.parametrize("formato", ["pdf", "xlsx"])
def test_facturas_respeta_proveedor_producto_y_fechas_incluyendo_todas_las_filas(api: TestClient, formato: str):
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, "FAC-EXP")["id"]
    proveedor = crear_proveedor(api, "Proveedor de exportación")
    compra(api, producto, proveedor_id=proveedor, numero="000123", fecha="2026-12-01")
    compra(api, producto, proveedor_id=proveedor, numero="000124", fecha="2026-12-05")
    compra(api, producto, proveedor_id=proveedor, numero="FUERA-FECHA", fecha="2026-11-30")
    hoja, filas = archivo(api, "facturas", formato, proveedor_id=proveedor, producto_id=producto, desde="2026-12-01", hasta="2026-12-05", pagina=2, por_pagina=1)
    if formato == 'xlsx':
        assert len(filas) == 2
        assert {f[0] for f in filas} == {'000123', '000124'}
        assert hoja['A8'].data_type == 's'
        assert hoja['C8'].number_format == 'dd/mm/yyyy'
        assert hoja['G8'].data_type == 'n' and hoja['G8'].number_format == '#,##0.00'
        assert 'Proveedor de exportación' in hoja['A4'].value
        assert '05/12/2026 (incluido)' in hoja['A4'].value
    else:
        assert '000123' in filas and '000124' in filas and 'FUERA-FECHA' not in filas
        assert 'Filtros aplicados' in filas and '2 registros exportados' in filas


@pytest.mark.parametrize("formato", ["pdf", "xlsx"])
def test_variaciones_mantiene_nulos_porcentajes_y_tipo_de_costo(api: TestClient, formato: str):
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, "COS-EXP")["id"]
    compra(api, producto, costo_unitario='10')
    compra(api, producto, costo_unitario='12')
    compra(api, producto, costo_unitario='8', tipo_costo='PROMOCIONAL')
    hoja, filas = archivo(api, 'variaciones-costo', formato, producto_id=producto, tipo='NORMAL', pagina=2, por_pagina=1)
    if formato == 'xlsx':
        assert len(filas) == 2
        assert filas[0][5:10] == (10, 12, 2, 0.2, 'Normal')
        assert filas[1][5] == 'N/D' and filas[1][8] == 'N/D'
        assert hoja['I8'].number_format == '+0.00%;-0.00%;0.00%'
        assert hoja['C8'].number_format == 'dd/mm/yyyy hh:mm'
    else:
        assert '+20.00 %' in filas and 'N/D' in filas
        assert 'Promocional' not in filas
    _, promocionales = archivo(api, 'variaciones-costo', formato, producto_id=producto, tipo='PROMOCIONAL')
    if formato == 'xlsx':
        assert len(promocionales) == 1 and promocionales[0][6] == 8
    else:
        assert 'Promocional' in promocionales and '1 registros exportados' in promocionales


@pytest.mark.parametrize('tipo', ['inventario', 'entradas', 'facturas', 'variaciones-costo'])
@pytest.mark.parametrize('formato', ['pdf', 'xlsx'])
def test_exportacion_vacia_es_un_documento_valido_con_encabezados(api: TestClient, tipo: str, formato: str):
    hoja, filas = archivo(api, tipo, formato)
    if formato == 'pdf':
        assert 'No se encontraron registros' in filas and 'SIRA' in filas
    else:
        assert 'SIRA' in hoja['A1'].value and '0' in hoja['A5'].value
        assert hoja['A7'].value
        assert 'No se encontraron registros' in filas[0][0]


def test_exportaciones_validan_parametros_y_requieren_sesion(api: TestClient):
    for tipo in ['inventario', 'entradas', 'facturas', 'variaciones-costo']:
        assert api.get(f'{BASE}/{tipo}/exportar', params={'formato':'csv'}).status_code == 422
        assert api.get(f'{BASE}/{tipo}/exportar', params={'zona_horaria':'NoExiste/Zona'}).status_code == 422
    assert api.get(f'{BASE}/facturas/exportar', params={'desde':'2026-12-10','hasta':'2026-12-01'}).status_code == 422
    assert api.get(f'{BASE}/variaciones-costo/exportar', params={'desde':'2026-12-10T00:00:00'}).status_code == 422
    api.cookies.clear()
    for tipo in ['inventario', 'entradas', 'facturas', 'variaciones-costo']:
        assert api.get(f'{BASE}/{tipo}/exportar').status_code == 401


@pytest.mark.parametrize("formato", ["pdf", "xlsx"])
def test_entradas_exporta_manuales_sin_factura_con_filtros_y_sin_paginacion(api: TestClient, formato: str):
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, "ENT-EXP")["id"]
    proveedor = crear_proveedor(api, "Proveedor entradas exportadas")
    compra(api, producto, proveedor_id=proveedor)
    compra(api, producto, proveedor_id=proveedor, numero="CON-FACTURA")
    documento, filas = archivo(api, "entradas", formato, proveedor_id=proveedor, producto_id=producto,
        estado="CONFIRMADA", origen="MANUAL", desde="2000-01-01T00:00:00Z", hasta="2100-01-01T00:00:00Z", pagina=2, por_pagina=1)
    if formato == "xlsx":
        assert len(filas) == 2
        assert {fila[4] for fila in filas} == {"Sin factura", "CON-FACTURA"}
        assert all(fila[1] == "Manual" for fila in filas)
        assert documento['C8'].number_format == 'dd/mm/yyyy hh:mm'
        assert documento['G8'].data_type == 'n'
        assert 'Origen: Manual' in documento['A4'].value
    else:
        assert 'Sin factura' in filas
        assert 'CON-FACTURA' in filas
        assert 'Entradas de inventario' in filas
