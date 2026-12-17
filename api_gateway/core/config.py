from pydantic_settings import BaseSettings
from typing import List

class Settings(BaseSettings):
    PROJECT_NAME: str = "API Gateway - Pastelería ERP"
    
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
        # Swagger de cada servicio (/docs) en desarrollo local: el botón Authorize llama al login del gateway
        "http://localhost:8001", "http://127.0.0.1:8001",
        "http://localhost:8002", "http://127.0.0.1:8002",
        "http://localhost:8003", "http://127.0.0.1:8003",
        "http://localhost:8004", "http://127.0.0.1:8004",
        "http://localhost:8005", "http://127.0.0.1:8005",
        "http://localhost:8006", "http://127.0.0.1:8006",
        "http://localhost:8007", "http://127.0.0.1:8007",
        "http://localhost:8008", "http://127.0.0.1:8008",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        # Dominios de producción: agrégalos con la variable BACKEND_CORS_ORIGINS en el .env
    ]
    
    # URLs internas de la red virtual de Docker
    AUTH_SERVICE_URL: str = "http://auth_service:8000"
    INVENTARIO_URL: str = "http://inventario:8000"
    RRHH_URL: str = "http://rrhh:8000"
    VENTAS_URL: str = "http://ventas:8000" 
    CATALOGO_URL: str = "http://catalogo_web:8000" 
    CLIENTES_URL: str = "http://clientes:8000"
    FINANZAS_URL: str = "http://finanzas:8000" 
    BOT_URL: str = "http://bot_whatsapp:8000"

    # Tiempo máximo de espera a un servicio (la facturación electrónica puede tardar)
    TIMEOUT_SEGUNDOS: float = 60.0

    # Límite de peticiones por IP y por minuto. Las rutas de acceso (login, registro...) tienen un límite más estricto.
    RATE_LIMIT_ACTIVO: bool = True
    RATE_LIMIT_GENERAL_POR_MINUTO: int = 600
    RATE_LIMIT_SENSIBLE_POR_MINUTO: int = 20
    # true solo si el gateway está detrás de un proxy de confianza (Nginx, balanceador): usa X-Forwarded-For como IP del cliente
    CONFIAR_EN_PROXY: bool = False

    class Config:
        env_file = ".env"

settings = Settings()
