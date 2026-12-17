from fastapi import FastAPI
from sqlalchemy import text
from fastapi.staticfiles import StaticFiles
import os
from api.routes import router as inventario_router
from api.vitrina import router as vitrina_router
from db.session import engine, Base

Base.metadata.create_all(bind=engine)

# create_all no agrega columnas a tablas existentes: se añaden si faltan (PostgreSQL)
_MIGRACIONES = [
    "ALTER TABLE insumos ADD COLUMN IF NOT EXISTS stock_minimo DOUBLE PRECISION DEFAULT 0",
    "ALTER TABLE insumos ADD COLUMN IF NOT EXISTS activo BOOLEAN DEFAULT TRUE",
    "ALTER TABLE productos ADD COLUMN IF NOT EXISTS categoria VARCHAR",
    "ALTER TABLE productos ADD COLUMN IF NOT EXISTS activo BOOLEAN DEFAULT TRUE",
    "ALTER TABLE presentaciones ADD COLUMN IF NOT EXISTS activo BOOLEAN DEFAULT TRUE",
    "ALTER TABLE presentaciones ADD COLUMN IF NOT EXISTS iva_porcentaje DOUBLE PRECISION DEFAULT 0",
]
with engine.begin() as conn:
    for sentencia in _MIGRACIONES:
        conn.execute(text(sentencia))

os.makedirs("static/images", exist_ok=True)

app = FastAPI(title="Inventario Service - Pastelería ERP")

# Exponer los archivos estáticos directamente en /static
app.mount("/static", StaticFiles(directory="static"), name="static")

@app.on_event("startup")
def republicar_catalogo():
    """Vuelve a publicar todos los productos para que el catálogo tenga categoría, precios y estado al día."""
    from db.session import SessionLocal
    from models.inventario import Producto
    from services.inventario_service import sincronizar_producto_a_mongo
    db = SessionLocal()
    try:
        for (pid,) in db.query(Producto.id).all():
            try:
                sincronizar_producto_a_mongo(db, pid)
            except Exception as e:
                print(f"⚠️ No se pudo publicar el producto {pid}: {e}")
    finally:
        db.close()

app.include_router(inventario_router, prefix="/inventario", tags=["Inventario y Recetas"])
app.include_router(vitrina_router, prefix="/inventario", tags=["Vitrina (productos terminados)"])

@app.get("/health")
def health_check():
    return {"status": "Inventario service is running"}