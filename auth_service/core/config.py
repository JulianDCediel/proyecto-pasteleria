from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "Auth Service - Pastelería ERP"
    SECRET_KEY: str = "clave_secreta_super_segura_cambiar_en_produccion"
    ALGORITHM: str = "HS256"
    DATABASE_URL: str = "postgresql://pasteleria_admin@postgres_db:5432/pasteleria_erp_db"

    # Sesión: el access token es corto y el refresh token permite renovarlo sin volver a escribir la clave.
    # Al renovar se revisa que el usuario siga activo, así que desactivar a alguien surte efecto en pocas horas.
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 8
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Bloqueo temporal de una cuenta tras demasiados intentos de login fallidos
    LOGIN_MAX_INTENTOS: int = 5
    LOGIN_BLOQUEO_MINUTOS: int = 15

    INTERNAL_API_KEY: str = ""  # Clave compartida para llamadas entre servicios
    FRONTEND_URL: str = "http://localhost:3000"  # Base de los enlaces enviados por correo

    # Correo saliente. Sin SMTP_HOST, los correos solo se escriben en el log (modo desarrollo).
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    # Dirección que envía los correos. El nombre visible del remitente es el de la tienda (Personalizar tienda).
    # Vacío = se usa SMTP_USER.
    SMTP_FROM: str = ""
    CATALOGO_SERVICE_URL: str = "http://catalogo_web:8000"  # De aquí sale el nombre de la tienda
    SMTP_STARTTLS: bool = True

    # CEO inicial: si no existe ningún CEO y ambos valores están definidos, se crea al arrancar
    ADMIN_EMAIL: str = ""
    ADMIN_PASSWORD: str = ""

    class Config:
        env_file = ".env"

settings = Settings()
