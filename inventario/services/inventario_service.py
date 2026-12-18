import os
import shutil
from datetime import datetime
from uuid import uuid4
from typing import Optional
from sqlalchemy import or_
from sqlalchemy.orm import Session
from fastapi import HTTPException, UploadFile
from pymongo import MongoClient

from models.inventario import (
    Insumo, Producto, Presentacion, RecetaItem, ImagenProducto, StockInsumo, MovimientoInventario
)
from schemas.inventario import (
    InsumoCreate, InsumoUpdate, ProductoCreate, ProductoUpdate, PresentacionCreate, PresentacionUpdate,
    ItemDescuentoVenta, RecetaItemCreate, AjusteStock
)
from core.config import settings

EXTENSIONES_PERMITIDAS = {"jpg", "jpeg", "png", "webp", "gif"}
LIMITE_MAXIMO = 200

# --- CLIENTE MONGODB (catálogo público: modelo de lectura) ---
mongo_client = MongoClient(settings.MONGO_URL)
mongo_db = mongo_client[settings.MONGO_DB_NAME]
coleccion_catalogo = mongo_db["catalogo_publico"]

def _limite(limit: int) -> int:
    return max(1, min(limit, LIMITE_MAXIMO))

def sincronizar_producto_a_mongo(db: Session, producto_id: int):
    """Publica el producto al catálogo. Solo las presentaciones activas son visibles."""
    producto = db.query(Producto).filter(Producto.id == producto_id).first()
    
    if not producto:
        coleccion_catalogo.delete_one({"_id": producto_id})
        return

    presentaciones = [
        {"id": p.id, "nombre_presentacion": p.nombre_presentacion, "precio": p.precio}
        for p in producto.presentaciones if p.activo is not False
    ]
    precios = [p["precio"] for p in presentaciones]
    doc_mongo = {
        "_id": producto.id,
        "nombre": producto.nombre,
        "descripcion": producto.descripcion,
        "categoria": producto.categoria,
        "activo": producto.activo is not False and bool(presentaciones),
        "imagenes": [img.url for img in producto.imagenes],
        "presentaciones": presentaciones,
        "precio_min": min(precios) if precios else None,
        "precio_max": max(precios) if precios else None,
    }
    # $set solo toca estos campos: el promedio de reseñas del mismo documento se conserva
    coleccion_catalogo.update_one({"_id": producto.id}, {"$set": doc_mongo}, upsert=True)

def _sync_seguro(db: Session, producto_id: int):
    """La BD relacional es la fuente de verdad: si Mongo falla, no se pierde el cambio."""
    try:
        sincronizar_producto_a_mongo(db, producto_id)
    except Exception as e:
        print(f"⚠️ No se pudo sincronizar el producto {producto_id} con el catálogo: {e}")

def _validar_insumos_existen(db: Session, ids):
    ids = set(ids)
    if not ids:
        return
    existentes = {i for (i,) in db.query(Insumo.id).filter(Insumo.id.in_(ids)).all()}
    faltan = ids - existentes
    if faltan:
        raise HTTPException(status_code=400, detail=f"Insumos inexistentes: {sorted(faltan)}")

# ---------------------------------------------------------------- INSUMOS
def crear_insumo(db: Session, insumo: InsumoCreate):
    db_insumo = Insumo(**insumo.model_dump())
    db.add(db_insumo)
    db.commit()
    db.refresh(db_insumo)
    return db_insumo

def obtener_insumos(db: Session, q: Optional[str] = None, solo_activos: bool = False, skip: int = 0, limit: int = 100):
    query = db.query(Insumo)
    if q:
        query = query.filter(Insumo.nombre.ilike(f"%{q}%"))
    if solo_activos:
        query = query.filter(Insumo.activo.isnot(False))
    return query.order_by(Insumo.nombre).offset(max(skip, 0)).limit(_limite(limit)).all()

def obtener_insumo(db: Session, insumo_id: int):
    insumo = db.query(Insumo).filter(Insumo.id == insumo_id).first()
    if not insumo:
        raise HTTPException(status_code=404, detail="Insumo no encontrado")
    return insumo

def actualizar_insumo(db: Session, insumo_id: int, datos: InsumoUpdate):
    insumo = obtener_insumo(db, insumo_id)
    for campo, valor in datos.model_dump(exclude_unset=True).items():
        setattr(insumo, campo, valor)
    db.commit()
    db.refresh(insumo)
    return insumo

# ------------------------------------------------------------- PRODUCTOS
def crear_producto_completo(db: Session, producto: ProductoCreate):
    _validar_insumos_existen(db, [r.insumo_id for p in producto.presentaciones for r in p.receta])

    db_producto = Producto(nombre=producto.nombre, descripcion=producto.descripcion, categoria=producto.categoria, activo=True)
    db.add(db_producto)
    db.flush()

    for pres_data in producto.presentaciones:
        db_pres = Presentacion(
            producto_id=db_producto.id,
            nombre_presentacion=pres_data.nombre_presentacion,
            precio=pres_data.precio,
            iva_porcentaje=pres_data.iva_porcentaje,
            activo=True,
        )
        db.add(db_pres)
        db.flush()
        for item_receta in pres_data.receta:
            db.add(RecetaItem(
                presentacion_id=db_pres.id,
                insumo_id=item_receta.insumo_id,
                cantidad_requerida=item_receta.cantidad_requerida
            ))

    db.commit()  # Todo el producto se guarda junto o no se guarda
    db.refresh(db_producto)
    _sync_seguro(db, db_producto.id)
    return db_producto

def listar_productos(db: Session, q: Optional[str] = None, categoria: Optional[str] = None,
                     activo: Optional[bool] = None, skip: int = 0, limit: int = 50):
    query = db.query(Producto)
    if q:
        query = query.filter(or_(Producto.nombre.ilike(f"%{q}%"), Producto.descripcion.ilike(f"%{q}%")))
    if categoria:
        query = query.filter(Producto.categoria.ilike(categoria))
    if activo is not None:
        query = query.filter(Producto.activo.is_(True) if activo else Producto.activo.is_(False))
    return query.order_by(Producto.nombre).offset(max(skip, 0)).limit(_limite(limit)).all()

def obtener_producto(db: Session, producto_id: int):
    producto = db.query(Producto).filter(Producto.id == producto_id).first()
    if not producto:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return producto

def actualizar_producto(db: Session, producto_id: int, datos: ProductoUpdate):
    producto = obtener_producto(db, producto_id)
    for campo, valor in datos.model_dump(exclude_unset=True).items():
        setattr(producto, campo, valor)
    db.commit()
    db.refresh(producto)
    _sync_seguro(db, producto.id)
    return producto

def subir_imagen_producto(db: Session, producto_id: int, file: UploadFile):
    producto = obtener_producto(db, producto_id)

    # Solo imágenes: la extensión del nombre enviado por el cliente no es confiable
    extension = (file.filename or "").rsplit(".", 1)[-1].lower()
    if extension not in EXTENSIONES_PERMITIDAS or not (file.content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="Solo se permiten imágenes (jpg, jpeg, png, webp, gif)")

    os.makedirs("static/images", exist_ok=True)
    nombre_archivo = f"{uuid4()}.{extension}"
    ruta_guardado = f"static/images/{nombre_archivo}"
    
    with open(ruta_guardado, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    url_final = f"{settings.PUBLIC_BASE_URL}/static/images/{nombre_archivo}"
    db.add(ImagenProducto(producto_id=producto.id, url=url_final))
    db.commit()
    db.refresh(producto)
    
    _sync_seguro(db, producto.id)
    return producto

def eliminar_imagen_producto(db: Session, imagen_id: int):
    db_img = db.query(ImagenProducto).filter(ImagenProducto.id == imagen_id).first()
    if not db_img:
        raise HTTPException(status_code=404, detail="Imagen no encontrada")
    
    producto_id = db_img.producto_id
    
    if "/static/" in db_img.url:
        ruta_fisica = f"static/{db_img.url.split('/static/')[1]}"
        if os.path.exists(ruta_fisica):
            os.remove(ruta_fisica)

    db.delete(db_img)
    db.commit()
    _sync_seguro(db, producto_id)
    return {"status": "success", "message": "Imagen eliminada del producto"}

# -------------------------------------------------- PRESENTACIONES Y RECETAS
def agregar_presentacion(db: Session, producto_id: int, presentacion: PresentacionCreate):
    producto = obtener_producto(db, producto_id)
    _validar_insumos_existen(db, [r.insumo_id for r in presentacion.receta])

    db_pres = Presentacion(
        producto_id=producto.id,
        nombre_presentacion=presentacion.nombre_presentacion,
        precio=presentacion.precio,
        iva_porcentaje=presentacion.iva_porcentaje,
        activo=True,
    )
    db.add(db_pres)
    db.flush()
    for item_receta in presentacion.receta:
        db.add(RecetaItem(
            presentacion_id=db_pres.id,
            insumo_id=item_receta.insumo_id,
            cantidad_requerida=item_receta.cantidad_requerida
        ))
    db.commit()
    db.refresh(db_pres)
    _sync_seguro(db, producto.id)
    return db_pres

def obtener_presentacion(db: Session, presentacion_id: int):
    pres = db.query(Presentacion).filter(Presentacion.id == presentacion_id).first()
    if not pres:
        raise HTTPException(status_code=404, detail="Presentación no encontrada")
    return pres

def actualizar_presentacion(db: Session, presentacion_id: int, datos: PresentacionUpdate):
    pres = obtener_presentacion(db, presentacion_id)
    for campo, valor in datos.model_dump(exclude_unset=True).items():
        setattr(pres, campo, valor)
    db.commit()
    db.refresh(pres)
    _sync_seguro(db, pres.producto_id)
    return pres

def eliminar_presentacion(db: Session, presentacion_id: int):
    db_pres = obtener_presentacion(db, presentacion_id)
    producto_id = db_pres.producto_id 
    db.delete(db_pres)
    db.commit()
    _sync_seguro(db, producto_id)
    return {"status": "success", "message": "Presentación eliminada"}

def agregar_insumo_a_receta(db: Session, presentacion_id: int, item_receta: RecetaItemCreate):
    obtener_presentacion(db, presentacion_id)
    _validar_insumos_existen(db, [item_receta.insumo_id])
        
    db_receta = RecetaItem(
        presentacion_id=presentacion_id,
        insumo_id=item_receta.insumo_id,
        cantidad_requerida=item_receta.cantidad_requerida
    )
    db.add(db_receta)
    db.commit()
    db.refresh(db_receta)
    return db_receta

def actualizar_cantidad_receta(db: Session, receta_id: int, cantidad_requerida: float):
    db_receta = db.query(RecetaItem).filter(RecetaItem.id == receta_id).first()
    if not db_receta:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")
    db_receta.cantidad_requerida = cantidad_requerida
    db.commit()
    db.refresh(db_receta)
    return db_receta

def eliminar_insumo_de_receta(db: Session, receta_id: int):
    db_receta = db.query(RecetaItem).filter(RecetaItem.id == receta_id).first()
    if not db_receta:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")
    
    db.delete(db_receta)
    db.commit()
    return {"status": "success", "message": "Ingrediente eliminado"}

# ------------------------------------------------------------------ STOCK
def _aplicar_movimiento(db: Session, insumo_id: int, sucursal_id: int, delta: float, tipo: str,
                        referencia: Optional[str] = None, usuario_id: Optional[str] = None, nota: Optional[str] = None):
    """Cambia el stock y deja el registro en el kardex. La fila se bloquea para evitar carreras."""
    stock = db.query(StockInsumo).filter(
        StockInsumo.insumo_id == insumo_id,
        StockInsumo.sucursal_id == sucursal_id
    ).with_for_update().first()
    if not stock:
        stock = StockInsumo(insumo_id=insumo_id, sucursal_id=sucursal_id, cantidad=0.0)
        db.add(stock)
        db.flush()
    stock.cantidad = round((stock.cantidad or 0.0) + delta, 4)
    db.add(MovimientoInventario(
        insumo_id=insumo_id, sucursal_id=sucursal_id, tipo=tipo, cantidad=round(delta, 4),
        saldo_resultante=stock.cantidad, referencia=referencia, usuario_id=usuario_id, nota=nota,
    ))
    return stock

def descontar_stock_por_venta(db: Session, items_vendidos: list[ItemDescuentoVenta]):
    """Descuenta los ingredientes de cada venta. Con pedido_id es idempotente: un reintento no descuenta dos veces."""
    pedidos_ya_descontados = set()
    for pid in {i.pedido_id for i in items_vendidos if i.pedido_id is not None}:
        existe = db.query(MovimientoInventario.id).filter(
            MovimientoInventario.tipo == "VENTA", MovimientoInventario.referencia == f"pedido:{pid}"
        ).first()
        if existe:
            pedidos_ya_descontados.add(pid)

    alertas = set()
    for item in items_vendidos:
        if item.pedido_id in pedidos_ya_descontados:
            continue
        recetas = db.query(RecetaItem).filter(RecetaItem.presentacion_id == item.presentacion_id).all()
        referencia = f"pedido:{item.pedido_id}" if item.pedido_id is not None else None
        for receta in recetas:
            stock = _aplicar_movimiento(
                db, receta.insumo_id, item.sucursal_id, -(receta.cantidad_requerida * item.cantidad),
                "VENTA", referencia=referencia, nota=f"presentacion:{item.presentacion_id} x{item.cantidad}",
            )
            insumo = db.query(Insumo).filter(Insumo.id == receta.insumo_id).first()
            if insumo and stock.cantidad <= (insumo.stock_minimo or 0.0):
                alertas.add(insumo.nombre)
    db.commit()
    return {
        "status": "success",
        "message": "Inventario descontado correctamente de las sucursales",
        "pedidos_ya_descontados": sorted(pedidos_ya_descontados),
        "insumos_en_alerta": sorted(alertas),
    }

def devolver_venta(db: Session, pedido_id: int):
    """Revierte el descuento de un pedido anulado, con los mismos montos que se descontaron."""
    referencia = f"pedido:{pedido_id}"
    ventas = db.query(MovimientoInventario).filter(
        MovimientoInventario.tipo == "VENTA", MovimientoInventario.referencia == referencia
    ).all()
    if not ventas:
        return {"status": "success", "message": "El pedido no tenía descuentos de inventario", "devueltos": 0}
    ya = db.query(MovimientoInventario.id).filter(
        MovimientoInventario.tipo == "DEVOLUCION", MovimientoInventario.referencia == referencia
    ).first()
    if ya:
        return {"status": "success", "message": "El pedido ya había sido devuelto", "devueltos": 0}
    for mov in ventas:
        _aplicar_movimiento(db, mov.insumo_id, mov.sucursal_id, -mov.cantidad, "DEVOLUCION",
                            referencia=referencia, nota="Anulación de pedido")
    db.commit()
    return {"status": "success", "message": "Inventario devuelto", "devueltos": len(ventas)}

def agregar_stock_insumo(db: Session, insumo_id: int, sucursal_id: int, cantidad_comprada: float,
                         usuario_id: Optional[str] = None, nota: Optional[str] = None):
    insumo = obtener_insumo(db, insumo_id)
    _aplicar_movimiento(db, insumo_id, sucursal_id, cantidad_comprada, "COMPRA", usuario_id=usuario_id, nota=nota)
    db.commit()
    db.refresh(insumo)
    return insumo

def ajustar_stock(db: Session, insumo_id: int, datos: AjusteStock, usuario_id: Optional[str] = None):
    """Conteo físico: la diferencia contra el sistema queda en el kardex como AJUSTE."""
    insumo = obtener_insumo(db, insumo_id)
    actual = db.query(StockInsumo).filter(
        StockInsumo.insumo_id == insumo_id, StockInsumo.sucursal_id == datos.sucursal_id
    ).first()
    diferencia = datos.cantidad_real - (actual.cantidad if actual else 0.0)
    if diferencia != 0:
        _aplicar_movimiento(db, insumo_id, datos.sucursal_id, diferencia, "AJUSTE", usuario_id=usuario_id, nota=datos.nota)
    db.commit()
    db.refresh(insumo)
    return insumo

def consultar_stock(db: Session, sucursal_id: Optional[int] = None, insumo_id: Optional[int] = None,
                    bajo_minimo: bool = False, skip: int = 0, limit: int = 100):
    query = db.query(StockInsumo, Insumo).join(Insumo, Insumo.id == StockInsumo.insumo_id)
    if sucursal_id is not None:
        query = query.filter(StockInsumo.sucursal_id == sucursal_id)
    if insumo_id is not None:
        query = query.filter(StockInsumo.insumo_id == insumo_id)
    filas = []
    for stock, insumo in query.order_by(Insumo.nombre, StockInsumo.sucursal_id).all():
        minimo = insumo.stock_minimo or 0.0
        bajo = stock.cantidad < 0 or (minimo > 0 and stock.cantidad <= minimo)
        if bajo_minimo and not bajo:
            continue
        filas.append({
            "insumo_id": insumo.id, "insumo": insumo.nombre, "unidad_medida": insumo.unidad_medida,
            "sucursal_id": stock.sucursal_id, "cantidad": stock.cantidad,
            "stock_minimo": minimo, "bajo_minimo": bajo,
        })
    return filas[max(skip, 0): max(skip, 0) + _limite(limit)]

def listar_movimientos(db: Session, insumo_id: Optional[int] = None, sucursal_id: Optional[int] = None,
                       tipo: Optional[str] = None, desde: Optional[datetime] = None, hasta: Optional[datetime] = None,
                       referencia: Optional[str] = None, skip: int = 0, limit: int = 100):
    query = db.query(MovimientoInventario)
    if insumo_id is not None:
        query = query.filter(MovimientoInventario.insumo_id == insumo_id)
    if sucursal_id is not None:
        query = query.filter(MovimientoInventario.sucursal_id == sucursal_id)
    if tipo:
        query = query.filter(MovimientoInventario.tipo == tipo.upper())
    if desde:
        query = query.filter(MovimientoInventario.fecha >= desde)
    if hasta:
        query = query.filter(MovimientoInventario.fecha <= hasta)
    if referencia:
        query = query.filter(MovimientoInventario.referencia == referencia)
    return query.order_by(MovimientoInventario.id.desc()).offset(max(skip, 0)).limit(_limite(limit)).all()

# --------------------------------------------------- REQUERIMIENTOS DE PRODUCCIÓN
def calcular_requerimientos(db: Session, sucursal_id: int, items: list) -> dict:
    """Insumos que consumen unas cantidades de producto (para el plan de producción).

    El plan solo incluye pedidos ya abonados o pagados, y el inventario se descuenta en ese primer pago,
    así que `stock_actual` YA tiene restado lo que consumen estos pedidos. Por eso:
    - `requerido` es lo que usan las recetas (informativo, ya está descontado).
    - `faltante` es lo que hay que comprar = lo que el stock quedó en negativo (nunca menor a 0).
    Restar otra vez `requerido` contaría el mismo consumo dos veces.
    """
    cantidades: dict = {}
    for it in items:
        cantidades[it["presentacion_id"]] = cantidades.get(it["presentacion_id"], 0) + it["cantidad"]

    presentaciones = db.query(Presentacion).filter(Presentacion.id.in_(list(cantidades))).all()
    encontradas = {p.id for p in presentaciones}
    requerido: dict = {}
    sin_receta = []
    for p in presentaciones:
        if not p.recetas:
            sin_receta.append(p.id)
        for r in p.recetas:
            requerido[r.insumo_id] = requerido.get(r.insumo_id, 0.0) + r.cantidad_requerida * cantidades[p.id]

    stock = {s.insumo_id: (s.cantidad or 0.0)
             for s in db.query(StockInsumo).filter(StockInsumo.sucursal_id == sucursal_id, StockInsumo.insumo_id.in_(list(requerido) or [0])).all()}
    filas = []
    for insumo in db.query(Insumo).filter(Insumo.id.in_(list(requerido) or [0])).order_by(Insumo.nombre).all():
        actual = stock.get(insumo.id, 0.0)
        minimo = insumo.stock_minimo or 0.0
        req = requerido[insumo.id]
        filas.append({
            "insumo_id": insumo.id, "insumo": insumo.nombre, "unidad_medida": insumo.unidad_medida,
            "requerido": round(req, 4), "stock_actual": round(actual, 4), "stock_minimo": minimo,
            "faltante": round(max(-actual, 0.0), 4),
            "bajo_minimo": actual < 0 or (minimo > 0 and actual <= minimo),
        })
    return {"insumos": filas, "sin_receta": sorted(sin_receta), "desconocidas": sorted(set(cantidades) - encontradas)}

# ------------------------------------------------------------ DISPONIBILIDAD
POCAS_UNIDADES = 3  # Con 3 o menos se avisa "pocas unidades"

def calcular_disponibilidad(db: Session, sucursal_id: int, presentacion_ids: Optional[list] = None) -> list:
    """Cuántas unidades de cada presentación se pueden preparar HOY con el stock de la sucursal.

    unidades_posibles = lo que alcance del insumo más escaso de la receta. Una presentación sin receta
    (ej: un producto que se compra hecho) no tiene control de stock: se considera disponible (None).
    """
    query = db.query(Presentacion).join(Producto, Producto.id == Presentacion.producto_id).filter(
        Presentacion.activo.isnot(False), Producto.activo.isnot(False)
    )
    if presentacion_ids is not None:
        query = query.filter(Presentacion.id.in_(presentacion_ids))
    presentaciones = query.all()

    stock = {s.insumo_id: max(s.cantidad or 0.0, 0.0)
             for s in db.query(StockInsumo).filter(StockInsumo.sucursal_id == sucursal_id).all()}
    insumos_activos = {i for (i,) in db.query(Insumo.id).filter(Insumo.activo.isnot(False)).all()}

    resultado = []
    for p in presentaciones:
        posibles = [
            int(stock.get(r.insumo_id, 0.0) // r.cantidad_requerida)
            for r in p.recetas if r.cantidad_requerida and r.cantidad_requerida > 0 and r.insumo_id in insumos_activos
        ]
        unidades = min(posibles) if posibles else None
        resultado.append({
            "presentacion_id": p.id,
            "producto_id": p.producto_id,
            "disponible": unidades is None or unidades >= 1,
            "unidades_posibles": unidades,
            "pocas_unidades": unidades is not None and 1 <= unidades <= POCAS_UNIDADES,
        })
    return resultado

# --- CONSULTA INTERNA (ventas): nombre, precio y disponibilidad de una presentación ---
def obtener_info_presentacion(db: Session, presentacion_id: int, sucursal_id: Optional[int] = None):
    pres = obtener_presentacion(db, presentacion_id)
    disponibilidad = None
    if sucursal_id is not None:
        disponibilidad = calcular_disponibilidad(db, sucursal_id, [presentacion_id])
    return {
        "unidades_posibles": disponibilidad[0]["unidades_posibles"] if disponibilidad else None,
        "disponible_en_sucursal": disponibilidad[0]["disponible"] if disponibilidad else None,
        "presentacion_id": pres.id,
        "producto_id": pres.producto_id,
        "nombre_producto": pres.producto.nombre,
        "nombre_presentacion": pres.nombre_presentacion,
        "nombre_completo": f"{pres.producto.nombre} - {pres.nombre_presentacion}",
        "categoria": pres.producto.categoria,
        "precio": pres.precio,
        "iva_porcentaje": pres.iva_porcentaje or 0.0,
        "activo": pres.activo is not False and pres.producto.activo is not False,
    }
