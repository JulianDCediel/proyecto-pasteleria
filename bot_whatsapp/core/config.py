from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "Bot WhatsApp - Pastelería ERP"
    INTERNAL_API_KEY: str = ""  # Clave compartida para llamadas entre servicios

    # WhatsApp Cloud API (Meta). Con ambos valores reales se envía de verdad; si no, se simula en el log.
    WHATSAPP_API_TOKEN: str = ""
    WHATSAPP_PHONE_ID: str = ""
    WHATSAPP_API_VERSION: str = "v23.0"

    # Plantillas aprobadas en Meta. Fuera de la ventana de 24 h (el cliente no ha escrito), Meta solo deja
    # enviar plantillas. Vacío = ese aviso se manda como texto libre (solo llega si el cliente escribió hace < 24 h).
    # pedido_listo:     {{1}} nombre, {{2}} número del pedido, {{3}} pastelería, {{4}} dónde recogerlo / domicilio
    # pedido_entregado: {{1}} nombre, {{2}} número del pedido, {{3}} pastelería (invita a calificar en la tienda)
    # pago_recibido:    {{1}} nombre, {{2}} monto pagado, {{3}} número del pedido, {{4}} pastelería, {{5}} saldo/entrega
    WHATSAPP_PLANTILLA_LISTO: str = ""
    WHATSAPP_PLANTILLA_ENTREGADO: str = ""
    WHATSAPP_PLANTILLA_PAGO: str = ""
    WHATSAPP_PLANTILLA_IDIOMA: str = "es"   # código de idioma con el que se creó la plantilla

    # Seguridad del webhook de Meta
    WHATSAPP_APP_SECRET: str = ""     # "App Secret" de tu app en Meta: firma cada petición (X-Hub-Signature-256)
    WHATSAPP_VERIFY_TOKEN: str = ""   # Texto que tú eliges y pegas en Meta al registrar el webhook
    VERIFICAR_FIRMA_WEBHOOK: bool = True  # Solo poner en false en desarrollo local
    
    # URL interna para mandar las reseñas al catálogo
    CATALOGO_SERVICE_URL: str = "http://catalogo_web:8000"

    # Las encuestas pendientes se guardan en Mongo para sobrevivir a reinicios
    MONGO_URL: str = "mongodb://mongo_db:27017"
    MONGO_DB_NAME: str = "pasteleria_cqrs_db"
    ENCUESTA_VIGENCIA_DIAS: int = 7

    class Config:
        env_file = ".env"

    @property
    def envio_real(self) -> bool:
        return bool(self.WHATSAPP_API_TOKEN and self.WHATSAPP_PHONE_ID
                    and not self.WHATSAPP_API_TOKEN.startswith("tu_") and not self.WHATSAPP_PHONE_ID.startswith("tu_"))

settings = Settings()
