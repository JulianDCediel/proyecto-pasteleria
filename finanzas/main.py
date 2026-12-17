from fastapi import FastAPI
from sqlalchemy import text
from api.routes import router as finanzas_router
from db.session import engine, Base

Base.metadata.create_all(bind=engine)

# create_all no agrega columnas a tablas existentes: se añaden si faltan (PostgreSQL)
_MIGRACIONES = [
    "ALTER TABLE transacciones_financieras ADD COLUMN IF NOT EXISTS sucursal_id INTEGER",
    "ALTER TABLE transacciones_financieras ADD COLUMN IF NOT EXISTS metodo_pago VARCHAR",
    "ALTER TABLE transacciones_financieras ADD COLUMN IF NOT EXISTS usuario_id VARCHAR",
    "ALTER TABLE transacciones_financieras ADD COLUMN IF NOT EXISTS clave_idempotencia VARCHAR",
    "ALTER TABLE transacciones_financieras ADD COLUMN IF NOT EXISTS anulada BOOLEAN DEFAULT FALSE",
    "ALTER TABLE transacciones_financieras ADD COLUMN IF NOT EXISTS reversa_de INTEGER",
    "ALTER TABLE transacciones_financieras ADD COLUMN IF NOT EXISTS motivo_anulacion VARCHAR",
    "CREATE UNIQUE INDEX IF NOT EXISTS ix_transacciones_clave_idempotencia ON transacciones_financieras (clave_idempotencia)",
    "CREATE INDEX IF NOT EXISTS ix_transacciones_sucursal_id ON transacciones_financieras (sucursal_id)",
    "CREATE INDEX IF NOT EXISTS ix_transacciones_anulada ON transacciones_financieras (anulada)",
    "CREATE INDEX IF NOT EXISTS ix_transacciones_referencia_id ON transacciones_financieras (referencia_id)",
]
with engine.begin() as conn:
    for sentencia in _MIGRACIONES:
        conn.execute(text(sentencia))

app = FastAPI(title="Finanzas y Flujo de Caja - Pastelería ERP")

app.include_router(finanzas_router, prefix="/finanzas", tags=["Finanzas"])

@app.get("/health")
def health_check():
    return {"status": "Finanzas service is running"}
