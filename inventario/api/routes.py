from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from db.session import get_db

from schemas.inventario import (
    InsumoCreate, InsumoUpdate, InsumoResponse, CompraInsumo, AjusteStock,
    ProductoCreate, ProductoUpdate, ProductoResponse,
    PresentacionCreate, PresentacionUpdate, PresentacionResponse,
    ItemDescuentoVenta, DevolucionVenta, RequerimientosRequest, RequerimientosResponse, RecetaItemCreate, RecetaItemUpdate, RecetaItemResponse,
    StockFila, MovimientoResponse, DisponibilidadResponse,
)
from services import inventario_service
from core.security import requerir_rol, requerir_clave_interna

router = APIRouter()

ADMIN = ["CEO", "GERENTE"]
PERSONAL = ["CEO", "GERENTE", "PASTELERA", "VENDEDOR", "CONTADOR"]
AUDITORIA = ["CEO", "GERENTE", "CONTADOR"]

# El personal de tienda y cocina solo ve el stock de SU sucursal (la del token)
ROLES_DE_SUCURSAL = {"VENDEDOR", "PASTELERA"}

def _sucursal_permitida(usuario: dict, pedida: Optional[int]) -> Optional[int]:
    if usuario["rol"] not in ROLES_DE_SUCURSAL:
        return pedida
    propia = usuario.get("id_sucursal")
    if propia is None:
        raise HTTPException(status_code=403, detail="Tu usuario no tiene una sucursal asignada")
    if pedida is not None and pedida != int(propia):
        raise HTTPException(status_code=403, detail="Solo puedes consultar el stock de tu sucursal")
    return int(propia)

def _solo_su_sucursal(insumo, usuario: dict):
    """Un insumo trae el stock de todas las sedes; al personal de sucursal se le deja solo el de la suya."""
    if usuario["rol"] not in ROLES_DE_SUCURSAL:
        return insumo
    propia = _sucursal_permitida(usuario, None)
    respuesta = InsumoResponse.model_validate(insumo)
    respuesta.stocks = [s for s in respuesta.stocks if s.sucursal_id == propia]
    return respuesta

# ------------------------------------------------------------------ INSUMOS
@router.post("/insumos", response_model=InsumoResponse)
def crear_insumo(insumo: InsumoCreate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return inventario_service.crear_insumo(db=db, insumo=insumo)

@router.get("/insumos", response_model=List[InsumoResponse])
def listar_insumos(
    q: Optional[str] = None, solo_activos: bool = False, skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(PERSONAL))
):
    insumos = inventario_service.obtener_insumos(db=db, q=q, solo_activos=solo_activos, skip=skip, limit=limit)
    return [_solo_su_sucursal(i, usuario) for i in insumos]

@router.get("/insumos/{insumo_id}", response_model=InsumoResponse)
def obtener_insumo(insumo_id: int, db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(PERSONAL))):
    return _solo_su_sucursal(inventario_service.obtener_insumo(db=db, insumo_id=insumo_id), usuario)

@router.put("/insumos/{insumo_id}", response_model=InsumoResponse)
def actualizar_insumo(insumo_id: int, datos: InsumoUpdate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return inventario_service.actualizar_insumo(db=db, insumo_id=insumo_id, datos=datos)

@router.put("/insumos/{insumo_id}/comprar", response_model=InsumoResponse)
def registrar_compra_insumo(
    insumo_id: int, compra: CompraInsumo,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(ADMIN))
):
    return inventario_service.agregar_stock_insumo(
        db=db, insumo_id=insumo_id, sucursal_id=compra.sucursal_id,
        cantidad_comprada=compra.cantidad_comprada, usuario_id=usuario["id"], nota=compra.nota,
    )

@router.post("/insumos/{insumo_id}/ajuste", response_model=InsumoResponse)
def ajustar_stock(
    insumo_id: int, datos: AjusteStock,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(ADMIN))
):
    """Conteo físico: fija la cantidad real en una sucursal. La diferencia queda en el kardex."""
    return inventario_service.ajustar_stock(db=db, insumo_id=insumo_id, datos=datos, usuario_id=usuario["id"])

# -------------------------------------------------------------------- STOCK
@router.get("/stock", response_model=List[StockFila])
def consultar_stock(
    sucursal_id: Optional[int] = None, insumo_id: Optional[int] = None, bajo_minimo: bool = False,
    skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(PERSONAL))
):
    """Stock por insumo y sucursal. Con bajo_minimo=true muestra solo lo que está por agotarse. Cada sucursal ve la suya."""
    sucursal_id = _sucursal_permitida(usuario, sucursal_id)
    return inventario_service.consultar_stock(db, sucursal_id, insumo_id, bajo_minimo, skip, limit)

@router.get("/alertas/stock-bajo", response_model=List[StockFila])
def alertas_stock_bajo(
    sucursal_id: Optional[int] = None,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(PERSONAL))
):
    sucursal_id = _sucursal_permitida(usuario, sucursal_id)
    return inventario_service.consultar_stock(db, sucursal_id=sucursal_id, bajo_minimo=True, limit=200)

@router.get("/disponibilidad", response_model=List[DisponibilidadResponse])
def disponibilidad_sucursal(
    sucursal_id: Optional[int] = None,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(PERSONAL))
):
    """Para cocina y POS (solo personal): cuántas unidades alcanzan a preparar los insumos de la sucursal. Es informativo:
    los pedidos son por encargo y nunca se bloquean por esto."""
    sucursal_id = _sucursal_permitida(usuario, sucursal_id)
    if sucursal_id is None:
        raise HTTPException(status_code=400, detail="Indica sucursal_id")
    return inventario_service.calcular_disponibilidad(db, sucursal_id)



@router.get("/movimientos", response_model=List[MovimientoResponse])
def listar_movimientos(
    insumo_id: Optional[int] = None, sucursal_id: Optional[int] = None, tipo: Optional[str] = None,
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None, referencia: Optional[str] = None,
    skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(AUDITORIA))
):
    """Kardex: compras, ventas, devoluciones y ajustes con su saldo resultante."""
    return inventario_service.listar_movimientos(db, insumo_id, sucursal_id, tipo, desde, hasta, referencia, skip, limit)

# ---------------------------------------------------------------- PRODUCTOS
@router.post("/productos", response_model=ProductoResponse)
def crear_producto_completo(producto: ProductoCreate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return inventario_service.crear_producto_completo(db=db, producto=producto)

@router.get("/productos", response_model=List[ProductoResponse])
def listar_productos(
    q: Optional[str] = None, categoria: Optional[str] = None, activo: Optional[bool] = None,
    skip: int = 0, limit: int = 50,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(PERSONAL))
):
    return inventario_service.listar_productos(db, q, categoria, activo, skip, limit)

@router.get("/productos/{producto_id}", response_model=ProductoResponse)
def obtener_producto(producto_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(PERSONAL))):
    return inventario_service.obtener_producto(db=db, producto_id=producto_id)

@router.put("/productos/{producto_id}", response_model=ProductoResponse)
def actualizar_producto(producto_id: int, datos: ProductoUpdate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    """Editar nombre, descripción, categoría o desactivar (activo=false) un producto."""
    return inventario_service.actualizar_producto(db=db, producto_id=producto_id, datos=datos)

# ----------------------------------------------------------------- IMÁGENES
@router.post("/productos/{producto_id}/imagen", response_model=ProductoResponse)
def subir_imagen(
    producto_id: int, file: UploadFile = File(...),
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))
):
    return inventario_service.subir_imagen_producto(db=db, producto_id=producto_id, file=file)

@router.delete("/imagenes/{imagen_id}")
def eliminar_imagen(imagen_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return inventario_service.eliminar_imagen_producto(db=db, imagen_id=imagen_id)

# ------------------------------------------------- PRESENTACIONES Y RECETAS
@router.post("/productos/{producto_id}/presentaciones", response_model=PresentacionResponse)
def agregar_presentacion(
    producto_id: int, presentacion: PresentacionCreate,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))
):
    return inventario_service.agregar_presentacion(db=db, producto_id=producto_id, presentacion=presentacion)

@router.get("/presentaciones/{presentacion_id}", response_model=PresentacionResponse)
def obtener_presentacion(presentacion_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(PERSONAL))):
    return inventario_service.obtener_presentacion(db=db, presentacion_id=presentacion_id)

@router.put("/presentaciones/{presentacion_id}", response_model=PresentacionResponse)
def actualizar_presentacion(
    presentacion_id: int, datos: PresentacionUpdate,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))
):
    """Cambiar el precio o nombre de una presentación, o desactivarla (activo=false)."""
    return inventario_service.actualizar_presentacion(db=db, presentacion_id=presentacion_id, datos=datos)

@router.delete("/presentaciones/{presentacion_id}")
def eliminar_presentacion(presentacion_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return inventario_service.eliminar_presentacion(db=db, presentacion_id=presentacion_id)

@router.post("/presentaciones/{presentacion_id}/receta", response_model=RecetaItemResponse)
def agregar_ingrediente_a_presentacion(
    presentacion_id: int, item: RecetaItemCreate,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))
):
    return inventario_service.agregar_insumo_a_receta(db=db, presentacion_id=presentacion_id, item_receta=item)

@router.put("/recetas/{receta_id}", response_model=RecetaItemResponse)
def actualizar_ingrediente(receta_id: int, datos: RecetaItemUpdate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return inventario_service.actualizar_cantidad_receta(db=db, receta_id=receta_id, cantidad_requerida=datos.cantidad_requerida)

@router.delete("/recetas/{receta_id}")
def quitar_ingrediente_de_presentacion(receta_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return inventario_service.eliminar_insumo_de_receta(db=db, receta_id=receta_id)

# --------------------------------------- RUTAS INTERNAS (X-Internal-Key)
@router.post("/descontar-venta")
def descontar_venta(
    items: List[ItemDescuentoVenta], db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)
):
    return inventario_service.descontar_stock_por_venta(db=db, items_vendidos=items)

@router.post("/requerimientos", response_model=RequerimientosResponse)
def requerimientos(datos: RequerimientosRequest, db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    """Ruta interna (ventas, plan de producción): insumos que consumen unas cantidades de producto."""
    return inventario_service.calcular_requerimientos(db, datos.sucursal_id, [i.model_dump() for i in datos.items])

@router.post("/devolver-venta")
def devolver_venta(datos: DevolucionVenta, db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    return inventario_service.devolver_venta(db=db, pedido_id=datos.pedido_id)

@router.get("/presentaciones/{presentacion_id}/info")
def info_presentacion(presentacion_id: int, sucursal_id: Optional[int] = None,
                      db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    return inventario_service.obtener_info_presentacion(db=db, presentacion_id=presentacion_id, sucursal_id=sucursal_id)
