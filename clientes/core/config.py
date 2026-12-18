from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "Clientes CRM - Pastelería ERP"
    DATABASE_URL: str = "postgresql://pasteleria_admin@postgres_db:5432/pasteleria_erp_db"
    SECRET_KEY: str = "clave_secreta_super_segura_cambiar_en_produccion"
    ALGORITHM: str = "HS256"
    INTERNAL_API_KEY: str = ""  # Clave compartida para llamadas entre servicios
    AUTH_SERVICE_URL: str = "http://auth_service:8000"  # Para heredar el contacto al crear el perfil
    CATALOGO_SERVICE_URL: str = "http://catalogo_web:8000"  # Para anonimizar reseñas al eliminar un cliente

    # Programa de fidelización
    PESOS_POR_PUNTO: int = 1000      # 1 punto por cada $1.000 de compra
    NIVEL_PLATA_PUNTOS: int = 500    # Puntos históricos para llegar a PLATA
    NIVEL_ORO_PUNTOS: int = 2000     # Puntos históricos para llegar a ORO
    class Config:
        env_file = ".env"

settings = Settings()