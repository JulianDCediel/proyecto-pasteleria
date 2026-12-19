from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "Ventas Service - Pastelería ERP"
    DATABASE_URL: str = "postgresql://pasteleria_admin@postgres_db:5432/pasteleria_erp_db"
    SECRET_KEY: str = "clave_secreta_super_segura_cambiar_en_produccion"
    ALGORITHM: str = "HS256"
    INTERNAL_API_KEY: str = ""  # Clave compartida para llamadas entre servicios
    
    FINANZAS_SERVICE_URL: str = "http://finanzas:8000"
    INVENTARIO_SERVICE_URL: str = "http://inventario:8000"
    BOT_SERVICE_URL: str = "http://bot_whatsapp:8000"
    AUTH_SERVICE_URL: str = "http://auth_service:8000"
    CLIENTES_SERVICE_URL: str = "http://clientes:8000"

    RRHH_SERVICE_URL: str = "http://rrhh:8000"
    CATALOGO_SERVICE_URL: str = "http://catalogo_web:8000"

    # Pedidos web (por encargo): fecha de entrega con anticipación mínima y máxima, en días
    ANTICIPACION_MINIMA_DIAS_ECOMMERCE: int = 3
    ANTICIPACION_MAXIMA_DIAS_ECOMMERCE: int = 90


    # Pedidos web sin pago: se anulan solos pasado este tiempo (0 = nunca)
    EXPIRAR_PEDIDOS_SIN_PAGO_HORAS: int = 48
    # Aviso por WhatsApp el día antes de la entrega. Apagado: no tiene plantilla aprobada en Meta.
    RECORDATORIO_ACTIVO: bool = False
    # Aviso "Recibimos tu pago" (plantilla pago_recibido), en la tienda y en el POS si el cliente tiene teléfono
    AVISO_PAGO_ACTIVO: bool = True
    # true = un VENDEDOR no puede vender en mostrador sin tener su caja abierta
    CAJA_OBLIGATORIA: bool = False

    # Abono mínimo del PRIMER pago de un pedido, como fracción del total (0.5 = la mitad)
    ABONO_MINIMO_FRACCION: float = 0.5


    # Pasarela de pagos en línea: Factus Pay (recaudos con QR Bre-B). En sandbox, los pagos de prueba se hacen
    # escaneando el QR con el simulador: https://pay-api-sandbox.factus.com.co/simulator
    FACTUS_PAY_URL: str = "https://pay-api-sandbox.factus.com.co"  # producción: https://pay-api.factus.com.co
    FACTUS_PAY_EMAIL: str = ""
    FACTUS_PAY_PASSWORD: str = ""
    FACTUS_PAY_WEBHOOK_KEY: str = ""  # La "llave" configurada en el panel de Factus Pay para el webhook
    FACTUS_PAY_EXPIRACION_SEGUNDOS: int = 86400  # Vigencia de cada QR (24 h). Si vence sin pago, se genera otro

    # Reintento automático de lo que quedó pendiente (inventario, finanzas, puntos, facturas)
    SINCRONIZACION_ACTIVA: bool = True
    SINCRONIZACION_INTERVALO_SEGUNDOS: int = 60
    FACTURA_MAX_INTENTOS: int = 5

    # --- FACTUS (SANDBOX API V2) ---
    FACTUS_API_URL: str = "https://api-sandbox.factus.com.co"
    FACTUS_NUMBERING_RANGE_ID: str = ""  # Rango de las facturas. Vacío = Factus usa el único rango activo
    FACTUS_NC_NUMBERING_RANGE_ID: str = ""  # Rango de las notas crédito. Vacío = Factus usa el único rango activo
    
    FACTUS_EMAIL: str = ""
    FACTUS_PASSWORD: str = ""
    FACTUS_CLIENT_ID: str = ""
    FACTUS_CLIENT_SECRET: str = ""

    class Config:
        env_file = ".env"

settings = Settings()
