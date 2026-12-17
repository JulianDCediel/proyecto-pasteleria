from datetime import datetime
from fastapi import APIRouter, Depends
from api.routes import db
from core.security import requerir_admin_tienda
from schemas.configuracion import ConfiguracionTienda

router = APIRouter()
coleccion_config = db["configuracion_tienda"]
ID_CONFIG = "tienda"


async def _leer() -> dict:
    doc = await coleccion_config.find_one({"_id": ID_CONFIG}) or {}
    # Se completa con los valores por defecto: así los campos nuevos nunca faltan.
    return ConfiguracionTienda(**{k: v for k, v in doc.items() if k in ConfiguracionTienda.model_fields}).model_dump()


@router.get("/configuracion", response_model=ConfiguracionTienda)
async def obtener_configuracion():
    """Pública: la tienda web la usa para mostrar nombre, logo, colores y contacto."""
    return await _leer()


@router.put("/configuracion", response_model=ConfiguracionTienda)
async def guardar_configuracion(datos: ConfiguracionTienda, usuario: dict = Depends(requerir_admin_tienda)):
    """Solo CEO/GERENTE (desde el panel interno)."""
    await coleccion_config.update_one(
        {"_id": ID_CONFIG},
        {"$set": {**datos.model_dump(), "actualizado_por": usuario["id"], "actualizado_en": datetime.utcnow()}},
        upsert=True,
    )
    return await _leer()
