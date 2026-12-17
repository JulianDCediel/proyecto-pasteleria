from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "Inventario Service - Pastelería ERP"
    DATABASE_URL: str = "postgresql://pasteleria_admin@postgres_db:5432/pasteleria_erp_db"
    SECRET_KEY: str = "clave_secreta_super_segura_cambiar_en_produccion"
    ALGORITHM: str = "HS256"
    INTERNAL_API_KEY: str = ""  # Clave compartida para llamadas entre servicios
    PUBLIC_BASE_URL: str = "http://localhost:8002"  # URL pública desde la que se sirven las imágenes
    
    # NUEVO: Conexión a MongoDB
    MONGO_URL: str = "mongodb://mongo_db:27017"
    MONGO_DB_NAME: str = "pasteleria_cqrs_db"

    class Config:
        env_file = ".env"

settings = Settings()