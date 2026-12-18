from typing import List, Optional
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from db.session import get_db
from schemas.clientes import (
    PerfilClienteResponse, PerfilClienteUpdate, MovimientoPuntosResponse, CanjePuntos, AjustePuntos,
    DireccionCreate, DireccionUpdate, DireccionResponse, AcumularPuntos, RevertirPuntos, DestinatarioPromocion,
)
from services import cliente_service as svc
from core.security import obtener_usuario_actual, requerir_rol, requerir_clave_interna

router = APIRouter()

STAFF = ["CEO", "GERENTE", "VENDEDOR"]
ADMIN = ["CEO", "GERENTE"]

# ---------------------------------------------- MI CUENTA (cliente en el e-commerce)
@router.get("/mi-perfil", response_model=PerfilClienteResponse)
def leer_mi_perfil(db: Session = Depends(get_db), usuario: dict = Depends(obtener_usuario_actual)):
    return svc.obtener_perfil(db, usuario["id"])

@router.put("/mi-perfil", response_model=PerfilClienteResponse)
def actualizar_mi_perfil(datos: PerfilClienteUpdate, db: Session = Depends(get_db), usuario: dict = Depends(obtener_usuario_actual)):
    return svc.actualizar_perfil(db, usuario["id"], datos)

@router.get("/mis-puntos", response_model=List[MovimientoPuntosResponse])
def mis_puntos(skip: int = 0, limit: int = 50, db: Session = Depends(get_db), usuario: dict = Depends(obtener_usuario_actual)):
    """Historial de puntos ganados, canjeados y revertidos."""
    return svc.historial_puntos(db, usuario["id"], skip, limit)

@router.get("/mis-direcciones", response_model=List[DireccionResponse])
def mis_direcciones(db: Session = Depends(get_db), usuario: dict = Depends(obtener_usuario_actual)):
    return svc.listar_direcciones(db, usuario["id"])

@router.post("/mis-direcciones", response_model=DireccionResponse)
def agregar_direccion(datos: DireccionCreate, db: Session = Depends(get_db), usuario: dict = Depends(obtener_usuario_actual)):
    return svc.crear_direccion(db, usuario["id"], datos)

@router.put("/mis-direcciones/{direccion_id}", response_model=DireccionResponse)
def editar_direccion(direccion_id: int, datos: DireccionUpdate, db: Session = Depends(get_db), usuario: dict = Depends(obtener_usuario_actual)):
    return svc.actualizar_direccion(db, usuario["id"], direccion_id, datos)

@router.delete("/mis-direcciones/{direccion_id}")
def borrar_direccion(direccion_id: int, db: Session = Depends(get_db), usuario: dict = Depends(obtener_usuario_actual)):
    return svc.eliminar_direccion(db, usuario["id"], direccion_id)

# --------------------------------------------- PUNTO DE VENTA (cajero / vendedor)
@router.get("/perfiles/{cliente_id}", response_model=PerfilClienteResponse)
def leer_perfil_cliente_pos(cliente_id: str, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(STAFF))):
    return svc.obtener_perfil_con_documento(db, cliente_id)

@router.put("/perfiles/{cliente_id}", response_model=PerfilClienteResponse)
def actualizar_perfil_cliente_pos(cliente_id: str, datos: PerfilClienteUpdate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(STAFF))):
    """El personal corrige la ficha del cliente; nombre y teléfono se sincronizan con su cuenta."""
    return svc.actualizar_perfil_desde_panel(db, cliente_id, datos)

@router.delete("/perfiles/{cliente_id}")
def eliminar_cliente(cliente_id: str, db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(ADMIN))):
    """Elimina los datos personales del cliente (Ley 1581). Sus pedidos y facturas se conservan."""
    return svc.eliminar_cliente(db, cliente_id, usuario["id"])

@router.get("/perfiles/{cliente_id}/puntos", response_model=List[MovimientoPuntosResponse])
def historial_puntos_cliente(cliente_id: str, skip: int = 0, limit: int = 50, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(STAFF))):
    return svc.historial_puntos(db, cliente_id, skip, limit)

@router.post("/perfiles/{cliente_id}/puntos/canjear", response_model=MovimientoPuntosResponse)
def canjear_puntos(cliente_id: str, datos: CanjePuntos, db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(STAFF))):
    """Descuenta puntos a cambio de un premio entregado en mostrador (queda anotado qué premio fue)."""
    return svc.canjear_puntos(db, cliente_id, datos.puntos, datos.nota, usuario["id"])

@router.post("/perfiles/{cliente_id}/puntos/ajuste", response_model=MovimientoPuntosResponse)
def ajustar_puntos(cliente_id: str, datos: AjustePuntos, db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(ADMIN))):
    """Corrección manual de puntos (con nota obligatoria para auditoría)."""
    return svc.ajustar_puntos(db, cliente_id, datos.puntos, datos.nota, usuario["id"])

# ------------------------------------------------------------ ADMINISTRACIÓN
@router.get("/directorio", response_model=List[PerfilClienteResponse])
def listar_todos_los_clientes(
    q: Optional[str] = None, nivel: Optional[str] = None, solo_promociones: bool = False,
    skip: int = 0, limit: int = 50,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(STAFF))
):
    """Directorio con búsqueda (teléfono, ciudad, id), filtro por nivel y paginación."""
    return svc.listar_perfiles(db, q, nivel, solo_promociones, skip, limit)

# ------------------------------------- RUTAS INTERNAS (X-Internal-Key, entre servicios)
@router.post("/internal/puntos")
def acumular_puntos(datos: AcumularPuntos, db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    """Ventas acredita puntos por un pedido pagado. Idempotente por pedido."""
    return svc.acumular_por_pedido(db, datos.cliente_id, datos.pedido_id, datos.monto)

@router.post("/internal/puntos/revertir")
def revertir_puntos(datos: RevertirPuntos, db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    """Ventas devuelve los puntos de un pedido anulado. Idempotente."""
    return svc.revertir_por_pedido(db, datos.pedido_id)

@router.get("/internal/promociones/destinatarios", response_model=List[DestinatarioPromocion])
def destinatarios_promocion(nivel_minimo: Optional[str] = None, limit: int = 200,
                            db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    """Para campañas del bot: clientes con teléfono que aceptaron promociones."""
    return svc.destinatarios_promocion(db, nivel_minimo, limit)
