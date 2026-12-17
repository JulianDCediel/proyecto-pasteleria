import logging
from fastapi import FastAPI
from api.routes import router as bot_router
from services import bot_service
from core.config import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(title="Bot WhatsApp - Pastelería ERP")

@app.on_event("startup")
def preparar_bot():
    bot_service.inicializar_indices()
    modo = "REAL (Cloud API de Meta)" if settings.envio_real else "SIMULADO (solo log)"
    logging.getLogger("bot").info("Envío de mensajes: %s", modo)

app.include_router(bot_router, prefix="/bot", tags=["WhatsApp"])

@app.get("/health")
def health_check():
    return {"status": "Bot de WhatsApp activo", "mongo": bot_service.mongo_disponible(), "envio_real": settings.envio_real}
