import logging
import re
from datetime import datetime, timedelta
from typing import Optional

import httpx
from pymongo import MongoClient
from pymongo.errors import PyMongoError, DuplicateKeyError

from core.config import settings

logger = logging.getLogger("bot")

_mongo = MongoClient(settings.MONGO_URL, serverSelectionTimeoutMS=3000)
_db = _mongo[settings.MONGO_DB_NAME]
# Encuestas pendientes por teléfono. Se guardan en Mongo (no en memoria) para sobrevivir a reinicios.
encuestas = _db["bot_encuestas_pendientes"]
# Ids de mensajes de Meta ya procesados: Meta reintenta el webhook y no debe contarse dos veces una calificación.
mensajes_procesados = _db["bot_mensajes_procesados"]

def inicializar_indices():
    try:
        encuestas.create_index("expira", expireAfterSeconds=0)  # Mongo borra solo las encuestas vencidas
        mensajes_procesados.create_index("fecha", expireAfterSeconds=2 * 24 * 3600)
    except PyMongoError as e:
        logger.warning("No se pudieron crear los índices del bot: %s", e)

def mongo_disponible() -> bool:
    try:
        _mongo.admin.command("ping")
        return True
    except PyMongoError:
        return False

# ----------------------------------------------------------------- envío
def enviar_mensaje_whatsapp(telefono: str, mensaje: str) -> bool:
    """Envía por la Cloud API de Meta; sin credenciales reales, lo simula en el log."""
    if not settings.envio_real:
        logger.info("\n%s\nWHATSAPP (SIMULADO) A: %s\n%s\n%s", "=" * 50, telefono, mensaje, "=" * 50)
        return True
    url = f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/{settings.WHATSAPP_PHONE_ID}/messages"
    cuerpo = {"messaging_product": "whatsapp", "to": telefono, "type": "text", "text": {"body": mensaje}}
    try:
        with httpx.Client() as client:
            res = client.post(url, json=cuerpo, timeout=10.0, headers={"Authorization": f"Bearer {settings.WHATSAPP_API_TOKEN}"})
        if res.status_code >= 400:
            # Fuera de la ventana de 24 h, Meta exige plantillas aprobadas para mensajes iniciados por el negocio
            logger.error("Meta rechazó el mensaje a %s (%s): %s", telefono, res.status_code, res.text)
            return False
        return True
    except httpx.HTTPError as e:
        logger.error("No se pudo enviar el mensaje a %s: %s", telefono, e)
        return False

def enviar_plantilla_whatsapp(telefono: str, plantilla: str, parametros: list[str]) -> bool:
    """Envía una plantilla aprobada en Meta. Cada parámetro reemplaza {{1}}, {{2}}… del cuerpo, en orden."""
    if not settings.envio_real:
        logger.info("\n%s\nWHATSAPP PLANTILLA (SIMULADA) '%s' A: %s\nParámetros: %s\n%s",
                    "=" * 50, plantilla, telefono, parametros, "=" * 50)
        return True
    url = f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/{settings.WHATSAPP_PHONE_ID}/messages"
    plantilla_json = {"name": plantilla, "language": {"code": settings.WHATSAPP_PLANTILLA_IDIOMA}}
    if parametros:
        plantilla_json["components"] = [{
            "type": "body",
            "parameters": [{"type": "text", "text": str(p)} for p in parametros],
        }]
    cuerpo = {"messaging_product": "whatsapp", "to": telefono, "type": "template", "template": plantilla_json}
    try:
        with httpx.Client() as client:
            res = client.post(url, json=cuerpo, timeout=10.0, headers={"Authorization": f"Bearer {settings.WHATSAPP_API_TOKEN}"})
        if res.status_code >= 400:
            logger.error("Meta rechazó la plantilla '%s' a %s (%s): %s", plantilla, telefono, res.status_code, res.text)
            return False
        logger.info("Plantilla '%s' enviada a %s", plantilla, telefono)
        return True
    except httpx.HTTPError as e:
        logger.error("No se pudo enviar la plantilla '%s' a %s: %s", plantilla, telefono, e)
        return False

# ------------------------------------------------------------ notificaciones
def nombre_tienda() -> str:
    """Nombre de la pastelería configurado en el panel (Personalizar tienda). Si no responde, uno genérico."""
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.CATALOGO_SERVICE_URL}/catalogo/configuracion", timeout=5.0)
        if res.status_code == 200 and res.json().get("nombre"):
            return res.json()["nombre"]
    except (httpx.HTTPError, ValueError) as e:
        logger.warning("No se pudo leer el nombre de la tienda: %s", e)
    return "nuestra pastelería"

def _primer_nombre(nombre: Optional[str]) -> str:
    return (nombre or "").strip().split(" ")[0] or "cliente"

def procesar_notificacion_entrega(datos) -> bool:
    if not datos.telefono:
        logger.warning("El cliente %s no tiene teléfono registrado.", datos.nombre_cliente)
        return False

    if settings.WHATSAPP_PLANTILLA_ENTREGADO:
        # Confirmación de entrega con la plantilla aprobada: invita a calificar en la tienda en línea
        return enviar_plantilla_whatsapp(
            datos.telefono, settings.WHATSAPP_PLANTILLA_ENTREGADO,
            [_primer_nombre(datos.nombre_cliente), str(datos.pedido_id), nombre_tienda()],
        )

    mensaje = (
        f"¡Hola {datos.nombre_cliente}! 👋\n"
        f"Tu pedido #{datos.pedido_id} de {nombre_tienda()} ha sido entregado.\n\n"
        f"¿Qué tal estuvo todo? Responde a este mensaje con un número del 1 al 5 "
        f"(siendo 5 'Me encantó' y 1 'No me gustó'). ⭐"
    )
    try:
        # Se guarda que este teléfono nos debe una respuesta
        encuestas.replace_one(
            {"_id": datos.telefono},
            {
                "_id": datos.telefono, "pedido_id": datos.pedido_id, "producto_id": datos.producto_id_principal,
                "cliente_id": datos.cliente_id, "nombre_cliente": datos.nombre_cliente,
                "creada": datetime.utcnow(), "expira": datetime.utcnow() + timedelta(days=settings.ENCUESTA_VIGENCIA_DIAS),
            },
            upsert=True,
        )
    except PyMongoError as e:
        logger.error("No se pudo guardar la encuesta pendiente de %s: %s", datos.telefono, e)
        return False
    return enviar_mensaje_whatsapp(datos.telefono, mensaje)

def _detalle_pago(datos, domicilio: bool, lugar: str) -> str:
    """Frase del aviso de pago según el caso: venta que se llevó al instante, abono con saldo o pago completo."""
    if datos.entregado:
        return "Esperamos que disfrutes tu compra."
    partes = []
    if (datos.saldo_pendiente or 0) > 0:
        saldo = f"${datos.saldo_pendiente:,.0f}".replace(",", ".")
        partes.append(f"Te queda un saldo de {saldo} para pagar {'al recibirlo' if domicilio else 'cuando lo recojas'}.")
    else:
        partes.append("Tu pedido quedó pagado por completo.")
    como = "para entregar en tu dirección" if domicilio else f"para recoger en {lugar}"
    cuando = f"para el {datos.fecha_entrega} " if datos.fecha_entrega else ""
    partes.append(f"Quedó programado {cuando}{como}, y te avisaremos cuando esté listo.")
    return " ".join(partes)

def procesar_notificacion_estado(datos) -> bool:
    """Avisa al cliente de un cambio en su pedido: pago confirmado, recordatorio del día antes, o listo."""
    domicilio = datos.tipo_entrega == "DOMICILIO"
    lugar = datos.sucursal_nombre or "la sucursal que elegiste"
    if datos.sucursal_direccion:
        lugar += f" ({datos.sucursal_direccion})"
    saludo = f"¡Hola {datos.nombre_cliente}! 🍰\n"
    fecha = f" para el {datos.fecha_entrega}" if datos.fecha_entrega else ""

    if datos.estado == "PAGO_CONFIRMADO":
        detalle = _detalle_pago(datos, domicilio, lugar)
        monto = f"${(datos.monto_pagado or 0):,.0f}".replace(",", ".")
        if settings.WHATSAPP_PLANTILLA_PAGO:
            return enviar_plantilla_whatsapp(
                datos.telefono, settings.WHATSAPP_PLANTILLA_PAGO,
                [_primer_nombre(datos.nombre_cliente), monto, str(datos.pedido_id), nombre_tienda(), detalle],
            )
        mensaje = (f"¡Hola, {_primer_nombre(datos.nombre_cliente)}! ✅\n\nRecibimos tu pago de {monto} por el pedido "
                   f"#{datos.pedido_id} de {nombre_tienda()}. {detalle}\n\nGracias por preferirnos. 🍰")
    elif datos.estado == "RECORDATORIO":
        como = "te lo llevaremos a tu dirección" if domicilio else f"te esperamos en {lugar}"
        cuando = f" ({datos.fecha_entrega})" if datos.fecha_entrega else ""
        mensaje = f"{saludo}Te recordamos que mañana{cuando} es la entrega de tu pedido #{datos.pedido_id}: {como}."
        if (datos.saldo_pendiente or 0) > 0:
            mensaje += f"\nTienes un saldo pendiente de ${datos.saldo_pendiente:,.0f} que puedes pagar al recibirlo."
    elif datos.estado == "LISTO":
        if settings.WHATSAPP_PLANTILLA_LISTO:
            # Aviso iniciado por el negocio: va con la plantilla aprobada
            if domicilio:
                donde_plantilla = "ya va en camino a tu dirección"
            elif datos.sucursal_nombre:
                donde_plantilla = f"te espera en {datos.sucursal_nombre}"
                if datos.sucursal_direccion:
                    donde_plantilla += f" ({datos.sucursal_direccion})"
            else:
                donde_plantilla = "te espera en nuestra tienda"
            return enviar_plantilla_whatsapp(
                datos.telefono, settings.WHATSAPP_PLANTILLA_LISTO,
                [_primer_nombre(datos.nombre_cliente), str(datos.pedido_id), nombre_tienda(), donde_plantilla],
            )
        donde = "ya está listo y va en camino a tu dirección" if domicilio else f"ya está listo para que pases a recogerlo en {lugar}"
        mensaje = f"{saludo}Tu pedido #{datos.pedido_id} de {nombre_tienda()} {donde}."
        if datos.fecha_entrega:
            mensaje += f"\nFecha acordada: {datos.fecha_entrega}."
    else:
        return False
    return enviar_mensaje_whatsapp(datos.telefono, mensaje)

# --------------------------------------------------------------- respuestas
def _extraer_calificacion(texto: str) -> Optional[int]:
    """Toma el primer número del 1 al 5 que aparezca solo (ej: '5', 'Le doy un 4')."""
    for numero in re.findall(r"(?<!\d)([1-5])(?!\d)", texto or ""):
        return int(numero)
    return None

def procesar_respuesta_cliente(telefono: str, texto_respuesta: str, mensaje_id: Optional[str] = None):
    # Meta reintenta el webhook: un mensaje ya visto no se vuelve a procesar
    if mensaje_id:
        try:
            mensajes_procesados.insert_one({"_id": mensaje_id, "fecha": datetime.utcnow()})
        except DuplicateKeyError:
            return True
        except PyMongoError as e:
            logger.warning("No se pudo registrar el mensaje %s: %s", mensaje_id, e)

    try:
        pendiente = encuestas.find_one({"_id": telefono})
    except PyMongoError as e:
        logger.error("No se pudo consultar la encuesta de %s: %s", telefono, e)
        return False
    if not pendiente:
        return enviar_mensaje_whatsapp(telefono, f"¡Hola! Gracias por escribir a {nombre_tienda()}. Si necesitas ayuda, visita nuestra tienda en línea.")

    calificacion = _extraer_calificacion(texto_respuesta)
    if calificacion is None:
        return enviar_mensaje_whatsapp(telefono, "Por favor, responde solo con un número del 1 al 5. ⭐")

    payload_resena = {
        "cliente_id": pendiente["cliente_id"],
        "nombre_cliente": pendiente["nombre_cliente"],
        "calificacion": calificacion,
        "comentario": texto_respuesta if len(texto_respuesta) > 2 else "Calificación vía WhatsApp",
    }
    try:
        with httpx.Client() as client:
            res = client.post(
                f"{settings.CATALOGO_SERVICE_URL}/catalogo/productos/{pendiente['producto_id']}/resenas",
                json=payload_resena, headers={"X-Internal-Key": settings.INTERNAL_API_KEY}, timeout=5.0,
            )
        if res.status_code >= 400:
            # La encuesta se conserva: el cliente puede volver a responder cuando el catálogo se recupere
            logger.error("El catálogo rechazó la reseña (%s): %s", res.status_code, res.text)
            return False
    except httpx.HTTPError as e:
        logger.error("Error enviando reseña al catálogo: %s", e)
        return False

    encuestas.delete_one({"_id": telefono})  # Solo se cierra la encuesta cuando la reseña quedó guardada
    return enviar_mensaje_whatsapp(telefono, "¡Gracias por tu calificación! 🍰 Tus comentarios nos ayudan a mejorar.")
