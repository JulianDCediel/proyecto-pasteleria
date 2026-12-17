import logging
from fastapi import FastAPI
from sqlalchemy import text
from api.routes import router as rrhh_router
from db.session import engine, Base

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

Base.metadata.create_all(bind=engine)

# create_all no agrega columnas a tablas existentes: se añaden si faltan (PostgreSQL)
_MIGRACIONES = [
    "ALTER TABLE sucursales ADD COLUMN IF NOT EXISTS ciudad VARCHAR",
    "ALTER TABLE sucursales ADD COLUMN IF NOT EXISTS telefono VARCHAR",
    "ALTER TABLE sucursales ADD COLUMN IF NOT EXISTS activa BOOLEAN DEFAULT TRUE",
    "ALTER TABLE sucursales ADD COLUMN IF NOT EXISTS dias_atencion VARCHAR DEFAULT '0,1,2,3,4,5,6'",
    "ALTER TABLE sucursales ADD COLUMN IF NOT EXISTS hora_apertura VARCHAR DEFAULT '08:00'",
    "ALTER TABLE sucursales ADD COLUMN IF NOT EXISTS hora_cierre VARCHAR DEFAULT '20:00'",
    "ALTER TABLE perfiles_empleados ADD COLUMN IF NOT EXISTS tipo_documento VARCHAR DEFAULT 'CC'",
    "ALTER TABLE perfiles_empleados ADD COLUMN IF NOT EXISTS numero_documento VARCHAR",
    "ALTER TABLE perfiles_empleados ADD COLUMN IF NOT EXISTS email VARCHAR",
    "ALTER TABLE perfiles_empleados ADD COLUMN IF NOT EXISTS telefono VARCHAR",
    "ALTER TABLE perfiles_empleados ADD COLUMN IF NOT EXISTS fecha_ingreso DATE",
    "ALTER TABLE perfiles_empleados ADD COLUMN IF NOT EXISTS fecha_retiro DATE",
    "ALTER TABLE perfiles_empleados ADD COLUMN IF NOT EXISTS motivo_retiro VARCHAR",
    "ALTER TABLE pagos_nomina ADD COLUMN IF NOT EXISTS estado_dian VARCHAR DEFAULT 'SIN_EMITIR'",
    "ALTER TABLE pagos_nomina ADD COLUMN IF NOT EXISTS error_dian TEXT",
    "ALTER TABLE pagos_nomina ADD COLUMN IF NOT EXISTS intentos_dian INTEGER DEFAULT 0",
    "CREATE INDEX IF NOT EXISTS ix_perfiles_empleados_numero_documento ON perfiles_empleados (numero_documento)",
    "CREATE INDEX IF NOT EXISTS ix_pagos_nomina_periodo ON pagos_nomina (periodo)",
    "CREATE INDEX IF NOT EXISTS ix_pagos_nomina_empleado_id ON pagos_nomina (empleado_id)",
]
with engine.begin() as conn:
    for sentencia in _MIGRACIONES:
        conn.execute(text(sentencia))
    # Pagos anteriores que ya tenían comprobante quedan como EMITIDA
    conn.execute(text("UPDATE pagos_nomina SET estado_dian = 'EMITIDA' WHERE numero_comprobante_dian IS NOT NULL AND (estado_dian IS NULL OR estado_dian = 'SIN_EMITIR')"))

app = FastAPI(title="RRHH Service - Pastelería ERP")

app.include_router(rrhh_router, prefix="/rrhh", tags=["Recursos Humanos"])

@app.get("/health")
def health_check():
    return {"status": "RRHH service is running"}
