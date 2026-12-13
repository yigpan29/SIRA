from decimal import Decimal as D
from types import SimpleNamespace

import pytest
from app.schemas.extraccion import LineaExtraida
from app.services.validacion_monetaria import evaluar, problemas_linea, huella


def linea(**cambios):
    datos = {"cantidad": "10", "costo_unitario": "10", "importe": "100", **cambios}
    return LineaExtraida.model_validate(datos)


def test_un_valor_ausente_no_se_inventa():
    r = evaluar(linea(costo_unitario=None, importe=None))
    assert r.costo is None and r.importe is None and r.descuento is None


def test_porcentaje_se_calcula_con_decimal_y_evidencia():
    r = evaluar(linea(importe="90", monetario={"precio_bruto_unitario": "10", "descuento_porcentaje": "10", "evidencia_descuento": "DESC 10%", "texto_original": "10 piezas 10.00 DESC 10% 90.00"}))
    assert r.descuento == D("10.00") and r.importe == D("90.00")
    assert not r.problemas


def test_neto_no_recibe_dos_veces_el_descuento():
    r = evaluar(linea(costo_unitario="9", descuento="10", importe="90", monetario={"precio_neto_unitario": "9", "descuento_incluido": True, "evidencia_descuento": "Precio neto 9.00; descuento 10.00"}))
    assert r.costo == D("9") and r.descuento is None and r.importe == D("90.00")
    assert not r.problemas


def test_bruto_y_neto_derivan_un_solo_descuento():
    r = evaluar(linea(importe="90", monetario={"precio_bruto_unitario": "10", "precio_neto_unitario": "9", "evidencia_descuento": "P. bruto 10.00; P. neto 9.00"}))
    assert r.descuento == D("10.00") and r.importe == D("90.00")
    assert not r.problemas


def test_descuento_por_unidad_no_se_confunde_con_total():
    r = evaluar(linea(importe="80", monetario={"precio_bruto_unitario": "10", "descuento_unitario": "2", "evidencia_descuento": "DESC/UND 2.00"}))
    assert r.descuento == D("20.00") and r.importe == D("80.00")


def test_total_con_impuesto_no_se_usa_como_neto():
    r = evaluar(linea(importe=None, monetario={"importe_con_impuesto": "107", "impuesto_linea": "7"}))
    assert r.referencia == D("100") and r.importe == D("100")
    assert not r.problemas


def test_no_se_acepta_el_descuento_inventado_ni_se_hace_cuadrar():
    r = evaluar(linea(descuento="5", importe="100"))
    assert any("evidencia" in p for p in r.problemas)
    assert any("no coincide" in p for p in r.problemas)


def test_porcentaje_y_dinero_contradictorios_requieren_revision():
    r = evaluar(linea(descuento="5", importe="95", monetario={"precio_bruto_unitario": "10", "descuento_porcentaje": "10", "evidencia_descuento": "DESC 10% / 5.00"}))
    assert any("entre sí" in p for p in r.problemas)


@pytest.mark.parametrize("valor", ["NaN", "Infinity", "-1", "texto", "999999999999999999999999999"])
def test_valor_monetario_invalido_no_llega_a_la_aritmetica(valor):
    assert evaluar(linea(monetario={"precio_bruto_unitario": valor})).problemas


def test_redondeo_por_linea_es_half_up():
    r = evaluar(linea(cantidad="3", costo_unitario="0.335", importe="1.01"))
    assert r.importe == D("1.01") and not r.problemas


def test_promocion_no_se_deduce_de_costo_anterior():
    r = evaluar(linea(promocion_sugerida=True))
    assert any("texto explícito" in p for p in r.problemas)


def test_revision_se_invalida_al_cambiar_cifras_y_no_modifica_original():
    original = linea(descuento="5", importe="100").model_dump(mode="json")
    detalle = SimpleNamespace(id=7, cantidad=D("10"), costo_unitario=D("10"), descuento=D("5"), importe=D("95"), datos_originales=original, entrada=SimpleNamespace(extraccion={}))
    assert problemas_linea(detalle)
    detalle.entrada.extraccion = {"revisiones_monetarias": {"7": {"huella": huella(detalle), "motivo": "Verificado en factura"}}}
    assert problemas_linea(detalle) == []
    detalle.descuento = D("4")
    assert problemas_linea(detalle)
    assert detalle.datos_originales == original


def test_precio_extraido_no_desborda_la_columna_postgresql():
    r = evaluar(linea(monetario={"precio_bruto_unitario": "999999999999"}))
    assert r.problemas
    assert r.costo == D("10")


def test_importe_calculado_no_desborda_la_columna_postgresql():
    r = evaluar(linea(cantidad="9999999999", costo_unitario="9999999999"))
    assert r.problemas
    assert r.importe is None


# Cifras de las 13 filas de Mafesa2, sin datos del cliente ni del documento fiscal.
FILAS_MAFESA = [
    ("24", "2.15", "9.30", "1.95", "3.28", "50.08"),
    ("12", "1.55", "0.00", "1.55", "1.30", "19.90"),
    ("12", "1.50", "0.00", "1.50", "1.26", "19.26"),
    ("2", "9.55", "0.00", "9.55", "1.34", "20.44"),
    ("12", "1.95", "0.00", "1.95", "1.64", "25.04"),
    ("6", "3.40", "0.00", "3.40", "1.43", "21.83"),
    ("4", "4.30", "0.00", "4.30", "1.20", "18.40"),
    ("12", "1.80", "0.00", "1.80", "1.51", "23.11"),
    ("6", "1.95", "0.00", "1.95", "0.82", "12.52"),
    ("6", "1.78", "10.02", "1.60", "0.67", "10.28"),
    ("6", "1.95", "10.00", "1.76", "0.74", "11.27"),
    ("2", "13.55", "10.00", "12.20", "1.71", "26.10"),
    ("6", "0.69", "9.90", "0.62", "0.26", "3.99"),
]


def test_mafesa_redondeo_unitario_sin_descuentos_fantasma_ni_filas_desplazadas():
    netos = []
    descuentos = []
    for cantidad, bruto, porcentaje, neto, impuesto, total in FILAS_MAFESA:
        r = evaluar(linea(cantidad=cantidad, costo_unitario=bruto, importe=None,
            monetario={"precio_bruto_unitario": bruto, "precio_neto_unitario": neto,
                "descuento_porcentaje": porcentaje, "impuesto_linea": impuesto,
                "importe_con_impuesto": total, "evidencia_descuento": f"Desc % {porcentaje}",
                "texto_original": f"{cantidad} {bruto} {porcentaje} {neto} {impuesto} {total}"}))
        assert not r.problemas, r.problemas
        assert abs(r.importe + D(impuesto) - D(total)) <= D("0.01")
        netos.append(r.importe)
        descuentos.append(r.descuento)
    assert sum(netos) == D("245.06")
    assert all(descuento == 0 for descuento in descuentos[1:9])
    assert sum(descuentos) == D("10.16")


def test_un_porcentaje_mal_leido_no_se_oculta_por_el_margen_de_redondeo():
    r = evaluar(linea(cantidad="6", costo_unitario="1.95", importe="10.53",
        monetario={"precio_bruto_unitario": "1.95", "precio_neto_unitario": "1.76",
            "descuento_porcentaje": "20", "evidencia_descuento": "Desc % 20"}))
    assert r.problemas


def test_precio_bruto_y_neto_se_distinguen_por_cifras_no_por_una_bandera_ambigua():
    r = evaluar(linea(cantidad="6", costo_unitario="1.95", importe=None,
        monetario={"precio_neto_unitario": "1.76", "descuento_porcentaje": "10",
            "descuento_incluido": True, "evidencia_descuento": "Desc % 10.00",
            "impuesto_linea": "0.74", "importe_con_impuesto": "11.27"}))
    assert not r.problemas
    assert r.costo == D("1.95")
    assert r.descuento == D("1.17")
    assert r.importe == D("10.53")


def test_un_precio_que_ya_es_neto_no_se_convierte_en_bruto_por_un_porcentaje():
    r = evaluar(linea(costo_unitario="9", importe="90", monetario={"precio_neto_unitario": "9", "descuento_porcentaje": "10", "descuento_incluido": True, "evidencia_descuento": "Precio neto 9.00; descuento incluido 10%"}))
    assert not r.problemas
    assert r.costo == D("9") and r.descuento is None and r.importe == D("90")
