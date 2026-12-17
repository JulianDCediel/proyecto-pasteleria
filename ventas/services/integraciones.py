"""Llamadas de ventas a servicios externos (Factus) y a otros microservicios.

Las llamadas a microservicios devuelven True/False o datos, nunca lanzan: quien las usa decide qué hacer
y lo pendiente se reintenta desde services/sincronizacion.py.
"""
import html as html_lib
import json
import logging
import re
import urllib.parse
from collections import defaultdict
from typing import Optional

import httpx
from fastapi import HTTPException

from core.config import settings

logger = logging.getLogger("ventas.integraciones")

HEADERS_INTERNOS = {"X-Internal-Key": settings.INTERNAL_API_KEY}

TIPOS_DOCUMENTO_DIAN = {"CC": "13", "NIT": "31", "CE": "22", "TI": "12", "PASAPORTE": "41"}

# Código DIAN del medio de pago: 10 efectivo, 48 tarjeta crédito, 42 consignación/transferencia
CODIGOS_PAGO_DIAN = {"EFECTIVO": "10", "TARJETA": "48"}
CODIGO_PAGO_DIGITAL = "42"

# ============================================================== CATÁLOGO / CONTACTO
def info_catalogo(presentacion_id: int, sucursal_id: Optional[int] = None) -> dict:
    """Nombre, precio y estado oficiales (inventario). El precio nunca se toma de lo que envía el cliente.
    Con sucursal_id también trae cuántas unidades alcanzan allí (`unidades_posibles`, None = sin control)."""
    try:
        with httpx.Client() as client:
            res = client.get(
                f"{settings.INVENTARIO_SERVICE_URL}/inventario/presentaciones/{presentacion_id}/info",
                headers=HEADERS_INTERNOS, timeout=5.0,
                params={"sucursal_id": sucursal_id} if sucursal_id is not None else None,
            )
    except httpx.HTTPError as e:
        logger.warning("No se pudo consultar el catálogo para la presentación %s: %s", presentacion_id, e)
        raise HTTPException(status_code=503, detail="No se pudo validar el producto con inventario. Intenta de nuevo.")
    if res.status_code == 404:
        raise HTTPException(status_code=400, detail=f"La presentación {presentacion_id} no existe en el catálogo")
    if res.status_code != 200:
        raise HTTPException(status_code=502, detail="Inventario respondió con un error al validar el producto")
    return res.json()

def descontar_vitrina(pedido_id: int, sucursal_id: int, items: list) -> None:
    """Venta de mostrador: descuenta las unidades de vitrina (todo o nada). Si no alcanzan, lanza 409 con el detalle."""
    try:
        with httpx.Client() as client:
            res = client.post(
                f"{settings.INVENTARIO_SERVICE_URL}/inventario/internal/vitrina/descontar",
                json={"pedido_id": pedido_id, "sucursal_id": sucursal_id, "items": items},
                headers=HEADERS_INTERNOS, timeout=8.0,
            )
    except httpx.HTTPError as e:
        logger.warning("No se pudo descontar la vitrina del pedido %s: %s", pedido_id, e)
        raise HTTPException(status_code=503, detail="No se pudo validar la vitrina con inventario. Intenta de nuevo.")
    if res.status_code == 409:
        raise HTTPException(status_code=409, detail=res.json().get("detail", "No hay suficientes unidades en vitrina"))
    if res.status_code != 200:
        raise HTTPException(status_code=502, detail="Inventario respondió con un error al descontar la vitrina")

def devolver_vitrina(pedido_id: int) -> bool:
    """Devuelve a vitrina las unidades de una venta (cuando la venta no se pudo completar o se anula)."""
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.INVENTARIO_SERVICE_URL}/inventario/internal/vitrina/devolver",
                              json={"pedido_id": pedido_id}, headers=HEADERS_INTERNOS, timeout=8.0)
        return res.status_code == 200
    except httpx.HTTPError as e:
        logger.warning("No se pudo devolver la vitrina del pedido %s: %s", pedido_id, e)
        return False

CONFIG_TIENDA_DEFECTO = {
    "nombre": "Nuestra pastelería", "emoji": "🍰", "color_primario": "#E84C7E",
    "correo_asunto": "Tu factura de {tienda} - Pedido #{pedido}",
    "correo_mensaje": "¡Gracias por tu compra! Adjuntamos la factura electrónica de tu pedido #{pedido}.",
    "correo_firma": "Con cariño,\nEquipo {tienda}",
}

# ============================================================== WOMPI (pagos en línea)
_cache_aceptacion: dict = {}

def wompi_activo() -> bool:
    return bool(settings.WOMPI_PUBLIC_KEY and settings.WOMPI_PRIVATE_KEY and settings.WOMPI_INTEGRITY_SECRET)

def _wompi_es_sandbox() -> bool:
    return "sandbox" in settings.WOMPI_API_URL

def _tokens_aceptacion() -> Optional[dict]:
    """Tokens de aceptación (términos y tratamiento de datos) del comercio. Se guardan 10 minutos."""
    import time
    if _cache_aceptacion.get("hasta", 0) > time.time():
        return _cache_aceptacion["tokens"]
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.WOMPI_API_URL}/merchants/info", timeout=10.0,
                             headers={"x-merchant-public-key": settings.WOMPI_PUBLIC_KEY})
        if res.status_code == 404:  # algunas cuentas aún usan la ruta anterior
            with httpx.Client() as client:
                res = client.get(f"{settings.WOMPI_API_URL}/merchants/{settings.WOMPI_PUBLIC_KEY}", timeout=10.0)
        res.raise_for_status()
        datos = res.json().get("data", {})
        tokens = {
            "acceptance_token": (datos.get("presigned_acceptance") or {}).get("acceptance_token"),
            "accept_personal_auth": (datos.get("presigned_personal_data_auth") or {}).get("acceptance_token"),
        }
        if not tokens["acceptance_token"]:
            logger.error("Wompi no devolvió el token de aceptación: %s", res.text[:300])
            return None
        _cache_aceptacion.update(tokens=tokens, hasta=time.time() + 600)
        return tokens
    except httpx.HTTPError as e:
        logger.error("No se pudieron obtener los tokens de aceptación de Wompi: %s", e)
        return None

def _qr_de(transaccion: dict) -> Optional[str]:
    """Imagen del QR (Wompi la entrega en base64, en formato SVG) como data URL lista para un <img>."""
    extra = (transaccion.get("payment_method") or {}).get("extra") or {}
    imagen = extra.get("qr_image")
    if not imagen:
        return None
    if imagen.startswith("data:"):
        return imagen
    tipo = "image/svg+xml" if imagen.startswith("PD94") or imagen.startswith("PHN2") else "image/png"
    return f"data:{tipo};base64,{imagen}"

def consultar_cobro_wompi(transaccion_id: str) -> Optional[dict]:
    """Estado de una transacción: {id, status, amount, qr}. None si Wompi no responde."""
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.WOMPI_API_URL}/transactions/{transaccion_id}", timeout=10.0,
                             headers={"Authorization": f"Bearer {settings.WOMPI_PRIVATE_KEY}", "Accept": "application/json"})
        res.raise_for_status()
        t = res.json().get("data", {})
        return {"id": t.get("id"), "status": t.get("status"), "amount": (t.get("amount_in_cents") or 0) / 100,
                "qr": _qr_de(t), "mensaje": t.get("status_message")}
    except (httpx.HTTPError, ValueError) as e:
        logger.warning("No se pudo consultar la transacción %s en Wompi: %s", transaccion_id, e)
        return None

def crear_cobro_wompi(pedido, monto: float) -> Optional[dict]:
    """Crea en Wompi un cobro por QR Bancolombia. Devuelve {id, qr} (el QR puede tardar unos segundos en salir)."""
    import hashlib
    import time
    tokens = _tokens_aceptacion()
    if not tokens:
        return None
    cfg = configuracion_tienda()
    centavos = int(round(float(monto) * 100))
    referencia = f"PED-{pedido.id}-{int(time.time())}"
    firma = hashlib.sha256(f"{referencia}{centavos}COP{settings.WOMPI_INTEGRITY_SECRET}".encode()).hexdigest()
    correo = (obtener_contacto_cliente(pedido.cliente_id) or {}).get("email") or cfg.get("email") or "sin-correo@example.com"
    metodo = {"type": "BANCOLOMBIA_QR", "payment_description": f"Pedido #{pedido.id} - {cfg['nombre']}"[:64]}
    if _wompi_es_sandbox():
        metodo["sandbox_status"] = settings.WOMPI_SANDBOX_STATUS
    cuerpo = {
        "amount_in_cents": centavos, "currency": "COP", "customer_email": correo, "reference": referencia,
        "signature": firma, "payment_method": metodo, "acceptance_token": tokens["acceptance_token"],
    }
    if tokens.get("accept_personal_auth"):
        cuerpo["accept_personal_auth"] = tokens["accept_personal_auth"]
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.WOMPI_API_URL}/transactions", json=cuerpo, timeout=15.0,
                              headers={"Authorization": f"Bearer {settings.WOMPI_PRIVATE_KEY}"})
        if res.status_code >= 400:
            logger.error("Wompi rechazó el cobro del pedido %s (%s): %s", pedido.id, res.status_code, res.text[:500])
            return None
        t = res.json().get("data", {})
    except (httpx.HTTPError, ValueError) as e:
        logger.error("No se pudo crear el cobro del pedido %s en Wompi: %s", pedido.id, e)
        return None
    # El QR no viene en la respuesta: se consulta unos segundos hasta que Wompi lo genere
    qr = _qr_de(t)
    for _ in range(8):
        if qr:
            break
        time.sleep(1)
        consulta = consultar_cobro_wompi(t["id"])
        qr = consulta and consulta.get("qr")
    logger.info("Cobro Wompi %s creado para el pedido %s (%s COP)%s", t.get("id"), pedido.id, monto, "" if qr else " - QR aún no disponible")
    return {"id": t.get("id"), "qr": qr}

def configuracion_tienda() -> dict:
    """Marca y textos configurados en el panel (catalogo_web). Si no responde, valores genéricos: el correo sale igual."""
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.CATALOGO_SERVICE_URL}/catalogo/configuracion", timeout=5.0)
            res.raise_for_status()
        return {**CONFIG_TIENDA_DEFECTO, **res.json()}
    except httpx.HTTPError as e:
        logger.warning("No se pudo leer la configuración de la tienda; se usan textos genéricos: %s", e)
        return dict(CONFIG_TIENDA_DEFECTO)

def _rellenar(plantilla: str, valores: dict) -> str:
    """Reemplaza {cliente}, {tienda}, {pedido}, {factura}. Lo demás queda tal cual (sin errores por llaves sueltas)."""
    for clave, valor in valores.items():
        plantilla = plantilla.replace("{" + clave + "}", str(valor))
    return plantilla

def domicilio_habilitado() -> bool:
    """¿La tienda web ofrece entregas a domicilio? (configuración en catalogo_web, la edita el CEO/GERENTE).
    Si catalogo_web no responde, el pedido web a domicilio se rechaza con 503 (no se asume habilitado)."""
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.CATALOGO_SERVICE_URL}/catalogo/configuracion", timeout=5.0)
            res.raise_for_status()
    except httpx.HTTPError as e:
        logger.warning("No se pudo consultar la configuración de la tienda: %s", e)
        raise HTTPException(status_code=503, detail="No se pudo validar el tipo de entrega. Intenta de nuevo.")
    return bool(res.json().get("domicilio_habilitado"))

def obtener_sucursal_publica(sucursal_id: int) -> Optional[dict]:
    """Sucursal abierta (rrhh). None si no existe o está cerrada. Si rrhh no responde, el pedido web se rechaza con 503."""
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.RRHH_SERVICE_URL}/rrhh/sucursales-publicas", timeout=5.0)
            res.raise_for_status()
    except httpx.HTTPError as e:
        logger.warning("No se pudo consultar las sucursales en rrhh: %s", e)
        raise HTTPException(status_code=503, detail="No se pudo validar la sucursal. Intenta de nuevo.")
    return next((s for s in res.json() if s.get("id") == sucursal_id), None)

def fechas_cerradas(sucursal_id: int, fecha) -> list:
    """Cierres (festivos, etc.) de la sucursal en esa fecha. Si rrhh no responde, el pedido web se rechaza con 503."""
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.RRHH_SERVICE_URL}/rrhh/sucursales-publicas/{sucursal_id}/calendario",
                             params={"desde": fecha.isoformat(), "hasta": fecha.isoformat()}, timeout=5.0)
            res.raise_for_status()
    except httpx.HTTPError as e:
        logger.warning("No se pudo consultar el calendario de la sucursal %s: %s", sucursal_id, e)
        raise HTTPException(status_code=503, detail="No se pudo validar la fecha de entrega. Intenta de nuevo.")
    return res.json().get("fechas_cerradas", [])

def obtener_contacto_cliente(cliente_id) -> dict:
    """Nombre y teléfono reales del cliente (auth_service). Devuelve {} si no se pueden obtener."""
    if not cliente_id:
        return {}
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.AUTH_SERVICE_URL}/auth/internal/usuarios/{cliente_id}",
                             headers=HEADERS_INTERNOS, timeout=5.0)
        return res.json() if res.status_code == 200 else {}
    except httpx.HTTPError as e:
        logger.warning("No se pudo consultar el contacto del cliente %s: %s", cliente_id, e)
        return {}

def normalizar_telefono_whatsapp(telefono: Optional[str]) -> Optional[str]:
    """Deja solo dígitos con indicativo de Colombia (57). Devuelve None si no parece un celular válido."""
    if not telefono:
        return None
    digitos = "".join(c for c in telefono if c.isdigit())
    if len(digitos) == 10 and digitos.startswith("3"):
        return "57" + digitos
    if len(digitos) == 12 and digitos.startswith("573"):
        return digitos
    return None

# ================================================================== INVENTARIO
def descontar_inventario(pedido) -> bool:
    """Idempotente en inventario (por pedido_id): se puede reintentar sin descontar dos veces."""
    items = [{"presentacion_id": d.presentacion_id, "cantidad": d.cantidad,
              "sucursal_id": pedido.id_sucursal,
              "pedido_id": pedido.id} for d in pedido.detalles]
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.INVENTARIO_SERVICE_URL}/inventario/descontar-venta",
                              json=items, headers=HEADERS_INTERNOS, timeout=10.0)
            res.raise_for_status()
        return True
    except Exception as e:
        logger.warning("No se pudo descontar el inventario del pedido %s: %s", pedido.id, e)
        return False

def requerimientos_de_insumos(sucursal_id: int, items: list) -> dict:
    """Insumos que consumen estas cantidades de producto (inventario). Si falla, devuelve el error sin romper el plan."""
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.INVENTARIO_SERVICE_URL}/inventario/requerimientos",
                              json={"sucursal_id": sucursal_id, "items": items}, headers=HEADERS_INTERNOS, timeout=10.0)
            res.raise_for_status()
        return res.json()
    except Exception as e:
        logger.warning("No se pudieron calcular los requerimientos de insumos: %s", e)
        return {"insumos": [], "sin_receta": [], "desconocidas": [], "error": "No se pudo consultar inventario"}

def devolver_inventario(pedido_id: int) -> bool:
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.INVENTARIO_SERVICE_URL}/inventario/devolver-venta",
                              json={"pedido_id": pedido_id}, headers=HEADERS_INTERNOS, timeout=10.0)
            res.raise_for_status()
        return True
    except Exception as e:
        logger.warning("No se pudo devolver el inventario del pedido %s: %s", pedido_id, e)
        return False

# ==================================================================== FINANZAS
def clave_pago(pago_id: int) -> str:
    return f"pago:{pago_id}"

def registrar_ingreso(pedido, pago) -> bool:
    """Idempotente en finanzas (clave pago:ID): reintentar no duplica el ingreso."""
    datos = {
        "tipo": "INGRESO",
        "categoria": "VENTA_ECOMMERCE" if pedido.origen == "ECOMMERCE" else "VENTA_POS",
        "monto": float(pago.monto),
        "descripcion": f"Pago de pedido #{pedido.id} vía {pago.metodo_pago}",
        "referencia_id": str(pedido.id),
        "sucursal_id": pedido.id_sucursal,
        "metodo_pago": pago.metodo_pago,
        "clave_idempotencia": clave_pago(pago.id),
    }
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.FINANZAS_SERVICE_URL}/finanzas/registrar",
                              json=datos, headers=HEADERS_INTERNOS, timeout=5.0)
            res.raise_for_status()
        return True
    except Exception as e:
        logger.warning("No se pudo registrar el ingreso del pago %s en finanzas: %s", pago.id, e)
        return False

def reversar_ingreso(pago_id: int, motivo: str) -> bool:
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.FINANZAS_SERVICE_URL}/finanzas/reversar-por-clave",
                              json={"clave_idempotencia": clave_pago(pago_id), "motivo": motivo},
                              headers=HEADERS_INTERNOS, timeout=5.0)
            res.raise_for_status()
        return True
    except Exception as e:
        logger.warning("No se pudo reversar el ingreso del pago %s: %s", pago_id, e)
        return False

# ==================================================================== CLIENTES
def acreditar_puntos(pedido) -> Optional[int]:
    """Puntos de fidelización por un pedido pagado (idempotente por pedido). Devuelve los puntos o None si falló."""
    if not pedido.cliente_id:
        return 0
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.CLIENTES_SERVICE_URL}/clientes/internal/puntos",
                              json={"cliente_id": str(pedido.cliente_id), "pedido_id": pedido.id, "monto": float(pedido.total_a_pagar)},
                              headers=HEADERS_INTERNOS, timeout=5.0)
            res.raise_for_status()
        return int(res.json().get("puntos", 0))
    except Exception as e:
        logger.warning("No se pudieron acreditar puntos del pedido %s: %s", pedido.id, e)
        return None

def revertir_puntos(pedido_id: int) -> bool:
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.CLIENTES_SERVICE_URL}/clientes/internal/puntos/revertir",
                              json={"pedido_id": pedido_id}, headers=HEADERS_INTERNOS, timeout=5.0)
            res.raise_for_status()
        return True
    except Exception as e:
        logger.warning("No se pudieron revertir los puntos del pedido %s: %s", pedido_id, e)
        return False

# ======================================================================== BOT
def notificar_bot(path: str, payload: dict) -> bool:
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.BOT_SERVICE_URL}/bot/{path}", json=payload, headers=HEADERS_INTERNOS, timeout=5.0)
            res.raise_for_status()
        return True
    except Exception as e:
        logger.warning("No se pudo notificar al bot (%s): %s", path, e)
        return False

# ====================================================================== FACTUS
def obtener_token_factus() -> Optional[str]:
    payload = {
        "grant_type": "password",
        "client_id": settings.FACTUS_CLIENT_ID,
        "client_secret": settings.FACTUS_CLIENT_SECRET,
        "username": settings.FACTUS_EMAIL,
        "password": settings.FACTUS_PASSWORD,
    }
    headers = {"Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded"}
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.FACTUS_API_URL}/oauth/token",
                              content=urllib.parse.urlencode(payload), headers=headers, timeout=10.0)
            res.raise_for_status()
            return res.json().get("access_token")
    except Exception as e:
        logger.error("Error obteniendo token de Factus: %s", e)
        return None

def _cliente_factus(facturar_a: Optional[dict], pedido=None) -> dict:
    if not facturar_a:
        # Consumidor final genérico. Dirección: la de la sucursal donde se vendió; correo y teléfono: los de la
        # tienda (Personalizar tienda). Nada queda fijo en el código.
        cfg = configuracion_tienda()
        direccion = None
        if pedido is not None and pedido.id_sucursal is not None:
            try:
                direccion = (obtener_sucursal_publica(pedido.id_sucursal) or {}).get("direccion")
            except HTTPException:
                direccion = None
        telefono = re.sub(r"\D", "", cfg.get("telefono") or cfg.get("whatsapp") or "")[-10:]
        cliente = {
            "identification_document_code": "13",
            "identification": "222222222222",
            "company": "Consumidor Final",
            "trade_name": "Consumidor Final",
            "address": direccion or cfg.get("direccion") or "No informado",
            "legal_organization_code": "2",
            "tribute_code": "ZZ",
            "country_code": "CO",
            "responsibilities": ["R-99-PN"],
            "municipality_code": "11001",
        }
        if cfg.get("email"):
            cliente["email"] = cfg["email"]
        if telefono:
            cliente["phone"] = telefono
        return cliente
    es_nit = facturar_a["tipo_documento"] == "NIT"
    numero = facturar_a["numero_documento"].strip()
    dv = None
    if es_nit and "-" in numero:
        numero, dv = numero.split("-", 1)
    cliente = {
        "identification_document_code": TIPOS_DOCUMENTO_DIAN[facturar_a["tipo_documento"]],
        "identification": numero,
        "legal_organization_code": "1" if es_nit else "2",
        "tribute_code": "ZZ",
        "country_code": "CO",
        "municipality_code": "11001",
        "address": facturar_a.get("direccion") or "No informado",
    }
    if dv:
        cliente["dv"] = dv
    if es_nit:
        cliente["company"] = facturar_a["nombre"]
        cliente["trade_name"] = facturar_a["nombre"]
    else:
        cliente["names"] = facturar_a["nombre"]
    cliente["responsibilities"] = ["R-99-PN"]  # No responsable / no aplica
    if facturar_a.get("email"):
        cliente["email"] = facturar_a["email"]
    if facturar_a.get("telefono"):
        cliente["phone"] = facturar_a["telefono"]
    return cliente

def _precio_neto(precio_final: float, tarifa: float) -> float:
    """Factus pide el precio SIN impuestos; nuestros precios ya incluyen el IVA."""
    return round(precio_final / (1 + tarifa / 100), 2) if tarifa > 0 else float(precio_final)

def _items_factus(pedido) -> list:
    items = []
    for d in pedido.detalles:
        tarifa = float(d.iva_porcentaje or 0.0)
        items.append({
            "code_reference": f"PROD-{d.presentacion_id}",
            "name": d.nombre_producto or f"Producto Pastelería {d.presentacion_id}",
            "quantity": f"{d.cantidad:.2f}",
            "discount_rate": "0.00",
            "price": f"{_precio_neto(d.precio_unitario, tarifa):.2f}",
            "unit_measure_code": "94",  # 94 = Unidad
            "standard_code": "999",
            "taxes": [{"code": "01", "rate": f"{tarifa:.2f}"}],  # 01 = IVA
        })
    return items

def total_factura(pedido) -> float:
    """Total que calculará Factus con las líneas (neto + IVA, redondeado por línea)."""
    total = 0.0
    for d in pedido.detalles:
        tarifa = float(d.iva_porcentaje or 0.0)
        neto = round(_precio_neto(d.precio_unitario, tarifa) * d.cantidad, 2)
        total += neto + round(neto * tarifa / 100, 2)
    return round(total, 2)

def _ajuste_redondeo(pedido) -> str:
    """Diferencia de centavos entre lo que el cliente pagó y lo que suman las líneas de la factura (solo con IVA)."""
    return f"{round(pedido.total_a_pagar - total_factura(pedido), 2):.2f}"

def _pagos_factus(pedido) -> list:
    """Un renglón por medio de pago, sumando los abonos del mismo medio."""
    por_codigo = defaultdict(float)
    for p in pedido.pagos:
        if p.estado == "APROBADO":
            por_codigo[CODIGOS_PAGO_DIAN.get(p.metodo_pago, CODIGO_PAGO_DIGITAL)] += p.monto
    if not por_codigo:
        por_codigo["10"] = pedido.total_a_pagar
    return [{
        "payment_form": "1",  # 1 = Contado
        "payment_method_code": codigo,
        "reference_code": f"pago-{pedido.id}-{codigo}",
        "amount": f"{monto:.2f}",
    } for codigo, monto in por_codigo.items()]

def _numbering_range() -> dict:
    rango = (settings.FACTUS_NUMBERING_RANGE_ID or "").strip()
    return {"numbering_range_id": int(rango)} if rango else {}

def referencia_factura(pedido) -> str:
    # Único por pedido aunque se reinicie la BD (Factus devuelve la factura vieja si repites el código)
    return f"FACT-PASTELERIA-{pedido.id}-{int(pedido.fecha_creacion.timestamp())}"

def parsear_respuesta_factus(data: dict) -> dict:
    """Extrae cufe, número, QR y URL pública de la respuesta de Factus v2."""
    contenido = data.get("data") or {}
    # v2 entrega el documento directo en 'data'. OJO: en una nota crédito, 'data.bill' es la factura
    # que se anula, no el documento nuevo, por eso solo se mira dentro de 'bill' si 'data' no trae número.
    if contenido.get("number") or contenido.get("cufe") or contenido.get("cude"):
        documento = contenido
    else:
        documento = contenido.get("bill") or contenido.get("credit_note") or contenido
    links = documento.get("links") or {}
    cufe = documento.get("cufe") or documento.get("cude")  # las notas crédito usan CUDE
    numero = documento.get("number")
    if not cufe and not numero:
        return {"ok": False, "error": "La respuesta de Factus no incluye cufe ni número", "raw": data}
    return {
        "ok": True, "cufe": cufe, "number": numero,
        "qr": links.get("qr") or documento.get("qr"),
        "public_url": links.get("public_url") or documento.get("public_url"),
        "raw": data,
    }

def _enviar_a_factus(ruta: str, payload: dict) -> dict:
    token = obtener_token_factus()
    if not token:
        return {"ok": False, "error": "No se pudo autenticar con Factus (revisa credenciales/URL)"}
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.FACTUS_API_URL}{ruta}", json=payload, timeout=30.0,
                              headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
        if res.status_code >= 400:
            logger.error("Factus rechazó %s (%s): %s", ruta, res.status_code, res.text)
            return {"ok": False, "error": f"HTTP {res.status_code}: {res.text}"}
        resultado = parsear_respuesta_factus(res.json())
        if not resultado["ok"]:
            resultado["error"] = f"Respuesta inesperada de Factus (HTTP {res.status_code}): {res.text}"
        return resultado
    except Exception as e:
        logger.error("Error llamando a Factus %s: %s", ruta, e)
        return {"ok": False, "error": str(e)}

def emitir_factura(pedido) -> dict:
    facturar_a = json.loads(pedido.facturar_a) if pedido.facturar_a else None
    payload = {
        "reference_code": referencia_factura(pedido),
        "document": "01",  # 01 = Factura Electrónica de Venta
        "operation_type": "10",
        "observation": f"Venta de {configuracion_tienda()['nombre']} - Origen: {pedido.origen}",
        "payment_details": _pagos_factus(pedido),
        "cash_rounding_amount": _ajuste_redondeo(pedido),
        "customer": _cliente_factus(facturar_a, pedido),
        "items": _items_factus(pedido),
        **_numbering_range(),
    }
    return _enviar_a_factus("/v2/bills/validate", payload)

def emitir_nota_credito(pedido, motivo: str) -> dict:
    """Anula una factura ya emitida con una nota crédito (concepto 2 = anulación de factura)."""
    facturar_a = json.loads(pedido.facturar_a) if pedido.facturar_a else None
    payload = {
        "reference_code": f"NC-PASTELERIA-{pedido.id}-{int(pedido.fecha_creacion.timestamp())}",
        "correction_concept_code": "2",
        "bill_number": pedido.numero_factura_dian,
        "observation": motivo[:500],
        "payment_details": _pagos_factus(pedido),
        # Factus exige el adquiriente: el mismo de la factura que se anula
        "customer": _cliente_factus(facturar_a, pedido),
        "items": _items_factus(pedido),
    }
    # Las notas crédito tienen su PROPIO rango de numeración: no se reutiliza el de las facturas
    rango_nc = (settings.FACTUS_NC_NUMBERING_RANGE_ID or "").strip()
    if rango_nc:
        payload["numbering_range_id"] = int(rango_nc)
    return _enviar_a_factus("/v2/credit-notes/validate", payload)

def enviar_correo(destino: str, asunto: str, cuerpo: str, cuerpo_html: Optional[str] = None,
                  adjunto_base64: Optional[str] = None, adjunto_nombre: str = "adjunto.pdf") -> bool:
    """Pide a auth_service que envíe un correo (reutiliza su SMTP). No lanza; devuelve si salió."""
    payload = {
        "destino": destino, "asunto": asunto, "cuerpo": cuerpo,
        "cuerpo_html": cuerpo_html, "adjunto_base64": adjunto_base64,
        "adjunto_nombre": adjunto_nombre, "adjunto_tipo": "application/pdf",
    }
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.AUTH_SERVICE_URL}/auth/internal/enviar-correo",
                              json=payload, headers=HEADERS_INTERNOS, timeout=30.0)
            res.raise_for_status()
        return bool(res.json().get("enviado"))
    except Exception as e:
        logger.warning("No se pudo enviar el correo a %s: %s", destino, e)
        return False

def enviar_factura_por_correo(pedido) -> bool:
    """Envía la factura electrónica al correo del cliente con el PDF adjunto. Idempotente a nivel de flujo:
    quien llama marca el pedido para no reenviarla. Devuelve True si el correo salió."""
    contacto = obtener_contacto_cliente(pedido.cliente_id)
    destino = (contacto or {}).get("email")
    if not destino:
        # Consumidor final o cliente sin correo: no hay a quién enviarla. Se da por resuelto para que
        # la sincronización no lo reintente cada minuto.
        logger.info("Pedido %s sin correo de cliente: no se envía la factura", pedido.id)
        return True
    nombre = (contacto or {}).get("nombre") or "cliente"

    # PDF de la factura desde Factus (si falla, igual enviamos el correo con el enlace).
    adjunto_b64 = None
    nombre_archivo = f"factura_{pedido.numero_factura_dian or pedido.id}.pdf"
    if pedido.numero_factura_dian:
        try:
            doc = descargar_documento_factus(pedido.numero_factura_dian, "pdf")
            adjunto_b64 = doc.get("archivo_base64")
            nombre_archivo = doc.get("file_name") or nombre_archivo
            if nombre_archivo and not nombre_archivo.lower().endswith(".pdf"):
                nombre_archivo += ".pdf"
        except Exception as e:
            logger.warning("No se pudo adjuntar el PDF de la factura del pedido %s: %s", pedido.id, e)

    # Nombre, color y textos salen de "Personalizar tienda" en el panel interno.
    cfg = configuracion_tienda()
    valores = {"cliente": nombre, "tienda": cfg["nombre"], "pedido": pedido.id, "factura": pedido.numero_factura_dian or "—"}
    asunto = _rellenar(cfg["correo_asunto"], valores).replace("\n", " ")
    mensaje = _rellenar(cfg["correo_mensaje"], valores)
    firma = _rellenar(cfg["correo_firma"], valores)
    color = cfg["color_primario"] if re.fullmatch(r"#[0-9a-fA-F]{6}", cfg.get("color_primario") or "") else "#E84C7E"
    enlace = pedido.factura_url

    texto = (
        f"Hola {nombre},\n\n{mensaje}\n\n"
        f"Número de factura: {pedido.numero_factura_dian or '—'}\n"
        + (f"Puedes verla también aquí: {enlace}\n\n" if enlace else "\n")
        + firma
    )

    def h(t: str) -> str:  # Texto escrito en el panel -> HTML seguro (sin etiquetas), respetando saltos de línea
        return html_lib.escape(t).replace("\n", "<br>")

    html = f"""
    <div style="font-family:system-ui,Arial,sans-serif;max-width:520px;margin:auto;color:#1F2937">
      <div style="background:{color};color:#fff;padding:20px;border-radius:14px 14px 0 0;text-align:center">
        <h2 style="margin:0">{h(cfg.get("emoji") or "")} {h(cfg["nombre"])}</h2>
      </div>
      <div style="border:1px solid #E5E7EB;border-top:none;border-radius:0 0 14px 14px;padding:24px">
        <p>Hola <b>{h(nombre)}</b>,</p>
        <p>{h(mensaje)}</p>
        <p style="color:#6B7280;font-size:14px">Número de factura: {h(str(pedido.numero_factura_dian or '—'))}</p>
        {f'<p><a href="{html_lib.escape(enlace, quote=True)}" style="display:inline-block;background:{color};color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px">Ver factura en línea</a></p>' if enlace else ''}
        <p style="margin-top:24px">{h(firma)}</p>
      </div>
    </div>
    """
    return enviar_correo(destino, asunto, texto, cuerpo_html=html, adjunto_base64=adjunto_b64, adjunto_nombre=nombre_archivo)

def descargar_documento_factus(numero: str, formato: str) -> dict:
    token = obtener_token_factus()
    if not token:
        raise HTTPException(status_code=502, detail="No se pudo autenticar con Factus")
    endpoint = "download-pdf" if formato == "pdf" else "download-attached-document-xml"
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.FACTUS_API_URL}/v2/bills/{numero}/{endpoint}", timeout=20.0,
                             headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
            res.raise_for_status()
            datos = res.json().get("data", {})
        return {
            "status": "success", "formato": formato,
            "archivo_base64": datos.get("pdf_base_64_encoded" if formato == "pdf" else "xml_base_64_encoded"),
            "file_name": datos.get("file_name", f"factura_{numero}"),
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Error obteniendo el documento de Factus: {e}")
