import logging
from fastapi import FastAPI
from sqlalchemy import text
from api.routes import router as ventas_router
from db.session import engine, Base
from services import sincronizacion

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

Base.metadata.create_all(bind=engine)

# create_all no agrega columnas a tablas existentes: se añaden si faltan (PostgreSQL).
# Las banderas "pendiente" nacen en TRUE para las filas viejas (ya estaban procesadas) y luego el default pasa a FALSE.
_MIGRACIONES = [
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS qr_pago_url VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS pago_pendiente_monto DOUBLE PRECISION",
    # La columna del cobro pendiente se llamaba wompi_transaccion_id: se renombra si existe
    "DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pedidos' "
    "AND column_name = 'wompi_transaccion_id') THEN ALTER TABLE pedidos RENAME COLUMN wompi_transaccion_id "
    "TO pasarela_referencia; END IF; END $$",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS pasarela_referencia VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS factura_url VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS factura_estado VARCHAR DEFAULT 'SIN_FACTURA'",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS factura_error TEXT",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS factura_respuesta TEXT",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS factura_intentos INTEGER DEFAULT 0",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS facturar_a TEXT",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS requiere_factura BOOLEAN DEFAULT TRUE",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS tipo_entrega VARCHAR DEFAULT 'RECOGER'",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS direccion_entrega VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS fecha_entrega_programada TIMESTAMP",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS notas TEXT",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS venta_vitrina BOOLEAN DEFAULT FALSE",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS anulado BOOLEAN DEFAULT FALSE",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS motivo_anulacion VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS fecha_anulacion TIMESTAMP",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS anulado_por VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS nota_credito_numero VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS nota_credito_cufe VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS nota_credito_respuesta TEXT",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS comprobante_archivo VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS comprobante_tipo VARCHAR",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS comprobante_subido_en TIMESTAMP",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS recordatorio_enviado BOOLEAN DEFAULT TRUE",
    "ALTER TABLE pedidos ALTER COLUMN recordatorio_enviado SET DEFAULT FALSE",
    "ALTER TABLE detalle_pedidos ADD COLUMN IF NOT EXISTS iva_porcentaje DOUBLE PRECISION DEFAULT 0",
    "ALTER TABLE historial_pagos ADD COLUMN IF NOT EXISTS usuario_id VARCHAR",
    "ALTER TABLE historial_pagos ADD COLUMN IF NOT EXISTS turno_id INTEGER",
    "CREATE INDEX IF NOT EXISTS ix_historial_pagos_turno_id ON historial_pagos (turno_id)",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS puntos_acreditados INTEGER DEFAULT 0",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS puntos_procesados BOOLEAN DEFAULT TRUE",
    "ALTER TABLE pedidos ALTER COLUMN puntos_procesados SET DEFAULT FALSE",
    "ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS factura_correo_enviado BOOLEAN DEFAULT TRUE",
    "ALTER TABLE pedidos ALTER COLUMN factura_correo_enviado SET DEFAULT FALSE",
    "ALTER TABLE detalle_pedidos ADD COLUMN IF NOT EXISTS nombre_producto VARCHAR",
    "ALTER TABLE historial_pagos ADD COLUMN IF NOT EXISTS referencia_externa VARCHAR",
    "ALTER TABLE historial_pagos ADD COLUMN IF NOT EXISTS finanzas_registrado BOOLEAN DEFAULT TRUE",
    "ALTER TABLE historial_pagos ALTER COLUMN finanzas_registrado SET DEFAULT FALSE",
    "ALTER TABLE historial_pagos ADD COLUMN IF NOT EXISTS finanzas_reversado BOOLEAN DEFAULT FALSE",
    "CREATE UNIQUE INDEX IF NOT EXISTS ix_historial_pagos_referencia_externa ON historial_pagos (referencia_externa)",
    "CREATE INDEX IF NOT EXISTS ix_pedidos_estado_pago ON pedidos (estado_pago)",
    "CREATE INDEX IF NOT EXISTS ix_pedidos_fecha_creacion ON pedidos (fecha_creacion)",
    "CREATE INDEX IF NOT EXISTS ix_pedidos_id_sucursal ON pedidos (id_sucursal)",
]
with engine.begin() as conn:
    for sentencia in _MIGRACIONES:
        conn.execute(text(sentencia))

app = FastAPI(title="Ventas Service - Pastelería ERP")

@app.on_event("startup")
def iniciar_sincronizacion():
    sincronizacion.iniciar_ciclo()

@app.on_event("shutdown")
def detener_sincronizacion():
    sincronizacion.detener_ciclo()

app.include_router(ventas_router, prefix="/ventas", tags=["Ventas y Pedidos"])

@app.get("/health")
def health_check():
    return {"status": "Ventas service is running"}
