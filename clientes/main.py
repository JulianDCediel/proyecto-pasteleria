from fastapi import FastAPI
from sqlalchemy import text
from api.routes import router as clientes_router
from db.session import engine, Base

Base.metadata.create_all(bind=engine)

# create_all no agrega columnas a tablas existentes: se añaden si faltan (PostgreSQL).
# Los puntos históricos de clientes que ya tenían saldo arrancan igual a su saldo actual.
with engine.begin() as conn:
    existia = conn.execute(text(
        "SELECT 1 FROM information_schema.columns WHERE table_name='perfiles_clientes' AND column_name='puntos_historicos'"
    )).first()
    conn.execute(text("ALTER TABLE perfiles_clientes ADD COLUMN IF NOT EXISTS puntos_historicos INTEGER DEFAULT 0"))
    if not existia:
        conn.execute(text("UPDATE perfiles_clientes SET puntos_historicos = COALESCE(puntos_acumulados, 0)"))
    conn.execute(text("ALTER TABLE perfiles_clientes ADD COLUMN IF NOT EXISTS nombre VARCHAR"))
    conn.execute(text("ALTER TABLE perfiles_clientes ADD COLUMN IF NOT EXISTS eliminado BOOLEAN NOT NULL DEFAULT FALSE"))
    conn.execute(text("ALTER TABLE perfiles_clientes ADD COLUMN IF NOT EXISTS fecha_eliminacion TIMESTAMP"))
    conn.execute(text("ALTER TABLE perfiles_clientes ADD COLUMN IF NOT EXISTS tipo_documento VARCHAR"))
    conn.execute(text("ALTER TABLE perfiles_clientes ADD COLUMN IF NOT EXISTS numero_documento VARCHAR"))

app = FastAPI(title="Clientes CRM - Pastelería ERP")

app.include_router(clientes_router, prefix="/clientes", tags=["Perfil y Fidelización"])

@app.get("/health")
def health_check():
    return {"status": "Clientes CRM is running"}
