import json
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from core.config import settings
from core.security import requerir_clave_interna, verificar_firma_meta
from schemas.bot import NotificacionEntrega, NotificacionEstado
from services import bot_service

router = APIRouter()

# --- RUTAS INTERNAS: las llama Ventas (X-Internal-Key) ---
@router.post("/notificar-entrega")
def notificar_entrega(datos: NotificacionEntrega, _: None = Depends(requerir_clave_interna)):
    """Avisa de la entrega y deja pendiente la encuesta de satisfacción."""
    enviado = bot_service.procesar_notificacion_entrega(datos)
    return {"status": "success" if enviado else "no_enviado", "message": "Notificación procesada"}

@router.post("/notificar-estado")
def notificar_estado(datos: NotificacionEstado, _: None = Depends(requerir_clave_interna)):
    """Avisa al cliente que su pedido está LISTO."""
    enviado = bot_service.procesar_notificacion_estado(datos)
    return {"status": "success" if enviado else "no_enviado"}

# --- WEBHOOK DE META: handshake de suscripción (Meta hace un GET al registrar la URL) ---
@router.get("/webhook")
def verificar_webhook(
    modo: str = Query(None, alias="hub.mode"),
    token: str = Query(None, alias="hub.verify_token"),
    desafio: str = Query(None, alias="hub.challenge"),
):
    if modo == "subscribe" and settings.WHATSAPP_VERIFY_TOKEN and token == settings.WHATSAPP_VERIFY_TOKEN:
        return Response(content=desafio or "", media_type="text/plain")
    raise HTTPException(status_code=403, detail="Token de verificación inválido")

def _extraer_mensajes(payload: dict) -> list:
    """Devuelve [(telefono, texto, id_mensaje)]. Acepta el formato real de Meta y el simplificado de pruebas."""
    if "entry" in payload:
        mensajes = []
        for entry in payload.get("entry", []):
            for cambio in entry.get("changes", []):
                for m in cambio.get("value", {}).get("messages", []):
                    if m.get("type") == "text":
                        mensajes.append((m.get("from", ""), m.get("text", {}).get("body", ""), m.get("id")))
        return mensajes
    if payload.get("telefono") and payload.get("mensaje"):
        return [(str(payload["telefono"]), str(payload["mensaje"]), None)]
    return []

# --- RUTA EXTERNA: el "Webhook" al que Meta/WhatsApp envía los mensajes del cliente ---
@router.post("/webhook")
async def recibir_mensaje_whatsapp(
    request: Request,
    x_hub_signature_256: str | None = Header(default=None),
):
    # La firma se calcula sobre el cuerpo crudo: se valida antes de interpretarlo
    cuerpo = await request.body()
    verificar_firma_meta(cuerpo, x_hub_signature_256)

    try:
        payload = json.loads(cuerpo)
    except ValueError:
        raise HTTPException(status_code=400, detail="JSON inválido")

    for telefono, texto, mensaje_id in _extraer_mensajes(payload):
        await run_in_threadpool(bot_service.procesar_respuesta_cliente, telefono=telefono, texto_respuesta=texto, mensaje_id=mensaje_id)
    return {"status": "success"}
