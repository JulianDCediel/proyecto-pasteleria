from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "RRHH Service - Pastelería ERP"
    DATABASE_URL: str = "postgresql://pasteleria_admin@postgres_db:5432/pasteleria_erp_db"
    SECRET_KEY: str = "clave_secreta_super_segura_cambiar_en_produccion"
    ALGORITHM: str = "HS256"
    INTERNAL_API_KEY: str = ""  # Clave compartida para llamadas entre servicios
    
    FINANZAS_SERVICE_URL: str = "http://finanzas:8000"
    AUTH_SERVICE_URL: str = "http://auth_service:8000"

    # --- Parámetros laborales (Colombia). Se actualizan cada año por decreto ---
    SMMLV: float = 1750905.0                 # Salario mínimo mensual 2026
    AUXILIO_TRANSPORTE: float = 249095.0     # Auxilio de transporte 2026 (aplica hasta 2 SMMLV)
    PORCENTAJE_SALUD_EMPLEADO: float = 4.0   # % del salario que aporta el empleado a salud
    PORCENTAJE_PENSION_EMPLEADO: float = 4.0 # % del salario que aporta el empleado a pensión

    # true = la nómina electrónica se simula localmente (sin llamar a Factus). Para cuentas sin acceso a la API de nómina.
    # La nómina electrónica de Factus solo viene con un paquete pago: apagada, el comprobante se genera local
    FACTUS_NOMINA_ACTIVA: bool = False
    FACTUS_NOMINA_RANGE_ID: str = ""  # Rango de la nómina electrónica (no el de facturas de venta)

    # --- CREDENCIALES OFICIALES FACTUS (SANDBOX API V2) ---
    FACTUS_API_URL: str = "https://api-sandbox.factus.com.co" 
    FACTUS_EMAIL: str = ""
    FACTUS_PASSWORD: str = ""
    FACTUS_CLIENT_ID: str = ""
    FACTUS_CLIENT_SECRET: str = ""

    class Config:
        env_file = ".env"

settings = Settings()
