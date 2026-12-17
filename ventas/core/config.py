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
    # Aviso por WhatsApp el día antes de la entrega
    RECORDATORIO_ACTIVO: bool = True
    # true = un VENDEDOR no puede vender en mostrador sin tener su caja abierta
    CAJA_OBLIGATORIA: bool = False

    # Abono mínimo del PRIMER pago de un pedido, como fracción del total (0.5 = la mitad)
    ABONO_MINIMO_FRACCION: float = 0.5

    # SOLO PRUEBAS: permite que un cliente marque como pagado su propio pedido web, sin pasarela real.
    # Debe quedar en False en producción (en producción el pago lo confirma la pasarela/empleado).
    PAGO_SIMULADO_ACTIVO: bool = False

    # Pasarela de pagos en línea: Wompi (QR Bancolombia). Con las tres llaves se usa de verdad; si falta alguna,
    # los pagos en línea siguen funcionando en modo simulado (botón 'Simular pago').
    WOMPI_API_URL: str = "https://sandbox.wompi.co/v1"   # producción: https://production.wompi.co/v1
    WOMPI_PUBLIC_KEY: str = ""        # pub_test_... / pub_prod_...
    WOMPI_PRIVATE_KEY: str = ""       # prv_test_... / prv_prod_...
    WOMPI_INTEGRITY_SECRET: str = ""  # test_integrity_... / prod_integrity_...
    WOMPI_EVENTS_SECRET: str = ""     # test_events_... (para el webhook, cuando se use)
    # Solo sandbox: resultado que Wompi simula para el QR (APPROVED, DECLINED o ERROR)
    WOMPI_SANDBOX_STATUS: str = "APPROVED"

    # Reintento automático de lo que quedó pendiente (inventario, finanzas, puntos, facturas)
    SINCRONIZACION_ACTIVA: bool = True
    SINCRONIZACION_INTERVALO_SEGUNDOS: int = 60
    FACTURA_MAX_INTENTOS: int = 5

    # --- FACTUS (SANDBOX API V2) ---
    FACTUS_API_URL: str = "https://api-sandbox.factus.com.co"
    FACTUS_PAY_URL: str = "https://sandbox-pay.factus.com.co/api" 
    FACTUS_NUMBERING_RANGE_ID: str = ""  # Rango de las facturas. Vacío = Factus usa el único rango activo
    FACTUS_NC_NUMBERING_RANGE_ID: str = ""  # Rango de las notas crédito. Vacío = Factus usa el único rango activo
    
    FACTUS_EMAIL: str = ""
    FACTUS_PASSWORD: str = ""
    FACTUS_CLIENT_ID: str = ""
    FACTUS_CLIENT_SECRET: str = ""

    class Config:
        env_file = ".env"

settings = Settings()
