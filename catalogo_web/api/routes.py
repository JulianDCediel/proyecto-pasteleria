import logging
import re
from typing import Optional
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from motor.motor_asyncio import AsyncIOMotorClient
from core.config import settings
from core.security import autorizar_resena, cliente_actual, requerir_clave_interna
from datetime import datetime

from schemas.catalogo import ResenaCreate

router = APIRouter()
logger = logging.getLogger("catalogo.resenas")

client = AsyncIOMotorClient(settings.MONGO_URL)
db = client[settings.MONGO_DB_NAME]
coleccion = db["catalogo_publico"]
coleccion_resenas = db["resenas_productos"]

ORDENES = {
    "recientes": [("_id", -1)],  # El id del producto crece con cada alta: el más alto es el más nuevo
    "nombre": [("nombre", 1)],
    "precio_asc": [("precio_min", 1)],
    "precio_desc": [("precio_min", -1)],
    "mejor_calificados": [("promedio_calificacion", -1), ("total_resenas", -1)],
}

async def crear_indices():
    """Índices para las búsquedas del catálogo (idempotente)."""
    await coleccion.create_index("categoria")
    await coleccion.create_index("activo")
    await coleccion.create_index("precio_min")
    await coleccion_resenas.create_index([("producto_id", 1), ("fecha", -1)])
    await coleccion_resenas.create_index([("producto_id", 1), ("cliente_id", 1)])

def _formatear_producto(doc: dict) -> dict:
    # Se conserva "_id" (lo usa el frontend actual) y se agrega "id"
    doc["id"] = doc["_id"]
    doc.setdefault("promedio_calificacion", 0.0)
    doc.setdefault("total_resenas", 0)
    return doc

# ------------------------------------------------------------------ PRODUCTOS
@router.get("/productos")
async def listar_productos(
    q: Optional[str] = Query(None, description="Texto a buscar en nombre o descripción"),
    categoria: Optional[str] = None,
    precio_min: Optional[float] = Query(None, ge=0),
    precio_max: Optional[float] = Query(None, ge=0),
    calificacion_min: Optional[float] = Query(None, ge=0, le=5),
    orden: str = Query("recientes", description="recientes | nombre | precio_asc | precio_desc | mejor_calificados"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
):
    """Catálogo público: solo productos activos con al menos una presentación activa."""
    if orden not in ORDENES:
        raise HTTPException(status_code=400, detail=f"orden debe ser uno de: {', '.join(ORDENES)}")

    filtro: dict = {"activo": True}
    if q:
        patron = {"$regex": re.escape(q), "$options": "i"}
        filtro["$or"] = [{"nombre": patron}, {"descripcion": patron}]
    if categoria:
        filtro["categoria"] = {"$regex": f"^{re.escape(categoria)}$", "$options": "i"}
    if precio_min is not None:
        filtro["precio_max"] = {"$gte": precio_min}
    if precio_max is not None:
        filtro.setdefault("precio_min", {})["$lte"] = precio_max
    if calificacion_min is not None:
        filtro["promedio_calificacion"] = {"$gte": calificacion_min}

    total = await coleccion.count_documents(filtro)
    cursor = coleccion.find(filtro).sort(ORDENES[orden]).skip(skip).limit(limit)
    items = [_formatear_producto(d) for d in await cursor.to_list(length=limit)]
    return {"total": total, "skip": skip, "limit": limit, "items": items}

@router.get("/categorias")
async def listar_categorias():
    """Categorías con productos activos y cuántos hay en cada una."""
    pipeline = [
        {"$match": {"activo": True, "categoria": {"$nin": [None, ""]}}},
        {"$group": {"_id": "$categoria", "total": {"$sum": 1}}},
        {"$sort": {"_id": 1}},
    ]
    filas = await coleccion.aggregate(pipeline).to_list(length=200)
    return [{"categoria": f["_id"], "total": f["total"]} for f in filas]

@router.get("/productos/{producto_id}")
async def obtener_producto_por_id(producto_id: int):
    producto = await coleccion.find_one({"_id": producto_id, "activo": True})
    if not producto:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return _formatear_producto(producto)

# ------------------------------------------------------- RESEÑAS Y CALIFICACIONES
async def _recalcular_promedio(producto_id: int):
    pipeline = [
        {"$match": {"producto_id": producto_id}},
        {"$group": {"_id": "$producto_id", "promedio": {"$avg": "$calificacion"}, "total": {"$sum": 1}}},
    ]
    estadisticas = await coleccion_resenas.aggregate(pipeline).to_list(length=1)
    if estadisticas:
        await coleccion.update_one(
            {"_id": producto_id},
            {"$set": {"promedio_calificacion": round(estadisticas[0]["promedio"], 1), "total_resenas": estadisticas[0]["total"]}},
        )

async def recalcular_todos_los_promedios():
    """Reconstruye promedio y total de reseñas de todo el catálogo a partir de la colección de reseñas.
    Se ejecuta al arrancar: corrige desfases (p. ej. tras restaurar un respaldo o republicar un producto)."""
    pipeline = [{"$group": {"_id": "$producto_id", "promedio": {"$avg": "$calificacion"}, "total": {"$sum": 1}}}]
    con_resenas = set()
    for f in await coleccion_resenas.aggregate(pipeline).to_list(length=None):
        con_resenas.add(f["_id"])
        await coleccion.update_one(
            {"_id": f["_id"]},
            {"$set": {"promedio_calificacion": round(f["promedio"], 1), "total_resenas": f["total"]}},
        )
    await coleccion.update_many(
        {"_id": {"$nin": list(con_resenas)}},
        {"$set": {"promedio_calificacion": 0.0, "total_resenas": 0}},
    )

async def _cliente_compro(cliente_id: str, producto: dict) -> bool:
    """Pregunta a ventas si el cliente recibió un pedido con alguna presentación de este producto.
    Si ventas no responde se rechaza (503): nunca se publica una reseña sin verificar la compra."""
    presentaciones = [p["id"] for p in producto.get("presentaciones", []) if "id" in p]
    if not presentaciones:
        return False
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.post(
                f"{settings.VENTAS_URL}/ventas/internal/compra-verificada",
                json={"cliente_id": cliente_id, "presentacion_ids": presentaciones},
                headers={"X-Internal-Key": settings.INTERNAL_API_KEY},
            )
            r.raise_for_status()
    except httpx.HTTPError as e:
        logger.warning("No se pudo verificar la compra con ventas: %s", e)
        raise HTTPException(status_code=503, detail="No pudimos verificar tu compra. Intenta de nuevo en un momento.")
    return bool(r.json().get("compro"))

@router.get("/productos/{producto_id}/resenas/puedo")
async def puedo_resenar(producto_id: int, cliente: dict = Depends(cliente_actual)):
    """¿Este cliente puede calificar el producto? motivo: ya_reseno | sin_compra | None."""
    producto = await coleccion.find_one({"_id": producto_id})
    if not producto:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    if await coleccion_resenas.find_one({"producto_id": producto_id, "cliente_id": cliente["id"]}):
        return {"puede": False, "motivo": "ya_reseno"}
    if not await _cliente_compro(cliente["id"], producto):
        return {"puede": False, "motivo": "sin_compra"}
    return {"puede": True, "motivo": None}

@router.post("/productos/{producto_id}/resenas")
async def agregar_resena_a_producto(
    producto_id: int,
    resena: ResenaCreate,
    autor: dict = Depends(autorizar_resena)
):
    producto = await coleccion.find_one({"_id": producto_id})
    if not producto:
        raise HTTPException(status_code=404, detail="El producto no existe en el catálogo")

    # Un cliente autenticado solo puede reseñar a su nombre, una vez por producto y si lo compró y recibió.
    # (El bot de WhatsApp entra con la clave interna: solo pide calificación después de una entrega.)
    if autor["origen"] == "cliente":
        resena.cliente_id = autor["id"]
        if await coleccion_resenas.find_one({"producto_id": producto_id, "cliente_id": autor["id"]}):
            raise HTTPException(status_code=409, detail="Ya dejaste una reseña para este producto")
        if not await _cliente_compro(autor["id"], producto):
            raise HTTPException(status_code=403, detail="Solo puedes calificar productos que hayas comprado y recibido")

    nueva_resena = resena.model_dump()
    nueva_resena["producto_id"] = producto_id
    nueva_resena["fecha"] = datetime.utcnow()
    resultado = await coleccion_resenas.insert_one(nueva_resena)
    await _recalcular_promedio(producto_id)

    return {"status": "success", "message": "Reseña guardada y promedio actualizado", "resena_id": str(resultado.inserted_id)}

@router.get("/productos/{producto_id}/resenas")
async def listar_resenas_de_producto(
    producto_id: int,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
):
    cursor = coleccion_resenas.find({"producto_id": producto_id}).sort("fecha", -1).skip(skip).limit(limit)
    resenas = []
    for doc in await cursor.to_list(length=limit):
        doc["id"] = str(doc.pop("_id"))
        resenas.append(doc)
    return resenas

@router.get("/productos/{producto_id}/resenas/resumen")
async def resumen_resenas(producto_id: int):
    """Promedio, total y cuántas reseñas hay de cada calificación (1 a 5)."""
    pipeline = [
        {"$match": {"producto_id": producto_id}},
        {"$group": {"_id": "$calificacion", "total": {"$sum": 1}}},
    ]
    filas = await coleccion_resenas.aggregate(pipeline).to_list(length=10)
    distribucion = {str(n): 0 for n in range(1, 6)}
    for f in filas:
        distribucion[str(f["_id"])] = f["total"]
    total = sum(distribucion.values())
    promedio = round(sum(int(k) * v for k, v in distribucion.items()) / total, 1) if total else 0.0
    return {"producto_id": producto_id, "promedio": promedio, "total": total, "distribucion": distribucion}


@router.post("/internal/resenas/anonimizar")
async def anonimizar_resenas_cliente(datos: dict, _: None = Depends(requerir_clave_interna)):
    """Cuando se elimina un cliente, sus reseñas quedan como "Cliente" y se conserva la calificación
    para no alterar el promedio de los productos."""
    cliente_id = str(datos.get("cliente_id") or "").strip()
    if not cliente_id:
        raise HTTPException(status_code=400, detail="Falta cliente_id")
    res = await coleccion_resenas.update_many({"cliente_id": cliente_id}, {"$set": {"nombre_cliente": "Cliente"}})
    return {"resenas_actualizadas": res.modified_count}
