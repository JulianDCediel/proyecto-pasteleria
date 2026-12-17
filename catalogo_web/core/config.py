from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "Catalogo Web E-Commerce"
    MONGO_URL: str = "mongodb://mongo_db:27017"
    MONGO_DB_NAME: str = "pasteleria_cqrs_db"

    # Validación de tokens (mismos valores que auth_service)
    SECRET_KEY: str = "clave_secreta_super_segura_cambiar_en_produccion"
    ALGORITHM: str = "HS256"
    INTERNAL_API_KEY: str = ""  # Clave compartida para llamadas entre servicios (bot de WhatsApp, ventas)
    VENTAS_URL: str = "http://ventas:8000"  # Para verificar que el cliente compró el producto antes de reseñarlo

    class Config:
        env_file = ".env"

settings = Settings()
