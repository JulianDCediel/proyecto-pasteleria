import json
import logging
import urllib.request
from typing import Optional
from sqlalchemy import or_
from sqlalchemy.orm import Session
from fastapi import HTTPException
from core.config import settings
from models.clientes import PerfilCliente, MovimientoPuntos, DireccionCliente
from schemas.clientes import PerfilClienteUpdate, DireccionCreate, DireccionUpdate

logger = logging.getLogger("clientes")
LIMITE_MAXIMO = 200

def _contacto_desde_auth(cliente_id: str) -> dict:
    """Pide nombre y teléfono del usuario a auth_service (para heredarlos al crear su perfil). {} si no se puede."""
    try:
        req = urllib.request.Request(
            f"{settings.AUTH_SERVICE_URL}/auth/internal/usuarios/{cliente_id}",
            headers={"X-Internal-Key": settings.INTERNAL_API_KEY},
        )
        with urllib.request.urlopen(req, timeout=4.0) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        logger.warning("No se pudo heredar el contacto del cliente %s desde auth: %s", cliente_id, e)
    return {}

# ------------------------------------------------------------------ niveles
def calcular_nivel(puntos_historicos: int) -> str:
    if puntos_historicos >= settings.NIVEL_ORO_PUNTOS:
        return "ORO"
    if puntos_historicos >= settings.NIVEL_PLATA_PUNTOS:
        return "PLATA"
    return "BRONCE"

def puntos_para_siguiente_nivel(puntos_historicos: int) -> Optional[int]:
    if puntos_historicos < settings.NIVEL_PLATA_PUNTOS:
        return settings.NIVEL_PLATA_PUNTOS - puntos_historicos
    if puntos_historicos < settings.NIVEL_ORO_PUNTOS:
        return settings.NIVEL_ORO_PUNTOS - puntos_historicos
    return None  # Ya está en el nivel más alto

def con_nivel(perfil: PerfilCliente) -> PerfilCliente:
    """Agrega al perfil los campos calculados que expone la API."""
    historicos = perfil.puntos_historicos or 0
    perfil.nivel = calcular_nivel(historicos)
    perfil.puntos_para_siguiente_nivel = puntos_para_siguiente_nivel(historicos)
    return perfil

# ------------------------------------------------------------------- perfil
def obtener_perfil(db: Session, cliente_id: str) -> PerfilCliente:
    perfil = db.query(PerfilCliente).filter(PerfilCliente.id == cliente_id).first()
    # Si es la primera vez que el cliente entra (o es un fantasma recién creado por POS), le creamos su perfil
    # y heredamos el teléfono que ya tenía en su cuenta, para que el panel no lo muestre "sin teléfono".
    if not perfil:
        contacto = _contacto_desde_auth(cliente_id)
        perfil = PerfilCliente(
            id=cliente_id, puntos_acumulados=0, puntos_historicos=0,
            nombre=contacto.get("nombre"), telefono=contacto.get("telefono"),
        )
        db.add(perfil)
        db.commit()
        db.refresh(perfil)
    return con_nivel(perfil)

def actualizar_perfil(db: Session, cliente_id: str, datos: PerfilClienteUpdate):
    perfil = obtener_perfil(db, cliente_id)

    if datos.nombre is not None:
        perfil.nombre = datos.nombre
    if datos.telefono is not None:
        tel_existente = db.query(PerfilCliente).filter(PerfilCliente.telefono == datos.telefono, PerfilCliente.id != cliente_id).first()
        if tel_existente:
            raise HTTPException(status_code=400, detail="Este teléfono ya está registrado")
        perfil.telefono = datos.telefono
        
    if datos.direccion_envio_principal is not None:
        perfil.direccion_envio_principal = datos.direccion_envio_principal
    if datos.ciudad is not None:
        perfil.ciudad = datos.ciudad
    if datos.fecha_nacimiento is not None:
        perfil.fecha_nacimiento = datos.fecha_nacimiento
    if datos.recibir_promociones_whatsapp is not None:
        perfil.recibir_promociones_whatsapp = datos.recibir_promociones_whatsapp

    db.commit()
    db.refresh(perfil)
    return con_nivel(perfil)

def listar_perfiles(db: Session, q: Optional[str] = None, nivel: Optional[str] = None,
                    solo_promociones: bool = False, skip: int = 0, limit: int = 50):
    query = db.query(PerfilCliente)
    if q:
        query = query.filter(or_(PerfilCliente.nombre.ilike(f"%{q}%"), PerfilCliente.telefono.ilike(f"%{q}%"),
                                 PerfilCliente.id.ilike(f"%{q}%"), PerfilCliente.ciudad.ilike(f"%{q}%")))
    if solo_promociones:
        query = query.filter(PerfilCliente.recibir_promociones_whatsapp.is_(True))
    if nivel:
        nivel = nivel.upper()
        if nivel == "ORO":
            query = query.filter(PerfilCliente.puntos_historicos >= settings.NIVEL_ORO_PUNTOS)
        elif nivel == "PLATA":
            query = query.filter(PerfilCliente.puntos_historicos >= settings.NIVEL_PLATA_PUNTOS,
                                 PerfilCliente.puntos_historicos < settings.NIVEL_ORO_PUNTOS)
        elif nivel == "BRONCE":
            query = query.filter(PerfilCliente.puntos_historicos < settings.NIVEL_PLATA_PUNTOS)
        else:
            raise HTTPException(status_code=400, detail="nivel debe ser BRONCE, PLATA u ORO")
    perfiles = query.order_by(PerfilCliente.fecha_registro.desc()).offset(max(skip, 0)).limit(max(1, min(limit, LIMITE_MAXIMO))).all()
    return [con_nivel(p) for p in perfiles]

# ------------------------------------------------------------------- puntos
def _aplicar_puntos(db: Session, cliente_id: str, puntos: int, tipo: str, pedido_id: Optional[int] = None,
                    nota: Optional[str] = None, usuario_id: Optional[str] = None) -> MovimientoPuntos:
    perfil = db.query(PerfilCliente).filter(PerfilCliente.id == cliente_id).with_for_update().first()
    if not perfil:
        perfil = PerfilCliente(id=cliente_id, puntos_acumulados=0, puntos_historicos=0)
        db.add(perfil)
        db.flush()
    perfil.puntos_acumulados = (perfil.puntos_acumulados or 0) + puntos
    if puntos > 0 and tipo == "ACUMULACION":
        perfil.puntos_historicos = (perfil.puntos_historicos or 0) + puntos
    mov = MovimientoPuntos(cliente_id=cliente_id, tipo=tipo, puntos=puntos, saldo_resultante=perfil.puntos_acumulados,
                           pedido_id=pedido_id, nota=nota, usuario_id=usuario_id)
    db.add(mov)
    return mov

def acumular_por_pedido(db: Session, cliente_id: str, pedido_id: int, monto: float) -> dict:
    """Idempotente por pedido: reenviar el mismo pedido no suma dos veces."""
    previo = db.query(MovimientoPuntos).filter(MovimientoPuntos.tipo == "ACUMULACION", MovimientoPuntos.pedido_id == pedido_id).first()
    if previo:
        return {"puntos": previo.puntos, "ya_acreditado": True}
    puntos = int(monto // settings.PESOS_POR_PUNTO)
    # Con 0 puntos igual se registra, para que el pedido quede marcado como procesado
    _aplicar_puntos(db, cliente_id, puntos, "ACUMULACION", pedido_id=pedido_id, nota=f"Compra pedido #{pedido_id}")
    db.commit()
    return {"puntos": puntos, "ya_acreditado": False}

def revertir_por_pedido(db: Session, pedido_id: int) -> dict:
    """Idempotente: devuelve los puntos de un pedido anulado. El nivel histórico también se descuenta."""
    ganado = db.query(MovimientoPuntos).filter(MovimientoPuntos.tipo == "ACUMULACION", MovimientoPuntos.pedido_id == pedido_id).first()
    if not ganado:
        return {"revertidos": 0, "motivo": "El pedido no había otorgado puntos"}
    ya = db.query(MovimientoPuntos).filter(MovimientoPuntos.tipo == "REVERSO", MovimientoPuntos.pedido_id == pedido_id).first()
    if ya:
        return {"revertidos": 0, "motivo": "Ya estaba revertido"}
    _aplicar_puntos(db, ganado.cliente_id, -ganado.puntos, "REVERSO", pedido_id=pedido_id, nota=f"Anulación pedido #{pedido_id}")
    perfil = db.query(PerfilCliente).filter(PerfilCliente.id == ganado.cliente_id).first()
    perfil.puntos_historicos = max((perfil.puntos_historicos or 0) - ganado.puntos, 0)
    db.commit()
    return {"revertidos": ganado.puntos}

def canjear_puntos(db: Session, cliente_id: str, puntos: int, nota: str, usuario_id: str) -> MovimientoPuntos:
    perfil = obtener_perfil(db, cliente_id)
    if (perfil.puntos_acumulados or 0) < puntos:
        raise HTTPException(status_code=400, detail=f"Saldo insuficiente: el cliente tiene {perfil.puntos_acumulados} puntos")
    mov = _aplicar_puntos(db, cliente_id, -puntos, "CANJE", nota=nota, usuario_id=usuario_id)
    db.commit()
    db.refresh(mov)
    return mov

def ajustar_puntos(db: Session, cliente_id: str, puntos: int, nota: str, usuario_id: str) -> MovimientoPuntos:
    perfil = obtener_perfil(db, cliente_id)
    if puntos == 0:
        raise HTTPException(status_code=400, detail="El ajuste no puede ser 0")
    if (perfil.puntos_acumulados or 0) + puntos < 0:
        raise HTTPException(status_code=400, detail="El ajuste dejaría el saldo en negativo")
    mov = _aplicar_puntos(db, cliente_id, puntos, "AJUSTE", nota=nota, usuario_id=usuario_id)
    db.commit()
    db.refresh(mov)
    return mov

def historial_puntos(db: Session, cliente_id: str, skip: int = 0, limit: int = 50):
    return (db.query(MovimientoPuntos).filter(MovimientoPuntos.cliente_id == cliente_id)
            .order_by(MovimientoPuntos.id.desc()).offset(max(skip, 0)).limit(max(1, min(limit, LIMITE_MAXIMO))).all())

# -------------------------------------------------------------- direcciones
def listar_direcciones(db: Session, cliente_id: str):
    obtener_perfil(db, cliente_id)
    return db.query(DireccionCliente).filter(DireccionCliente.cliente_id == cliente_id).order_by(DireccionCliente.principal.desc(), DireccionCliente.id).all()

def _desmarcar_principales(db: Session, cliente_id: str, excepto_id: Optional[int] = None):
    q = db.query(DireccionCliente).filter(DireccionCliente.cliente_id == cliente_id, DireccionCliente.principal.is_(True))
    if excepto_id is not None:
        q = q.filter(DireccionCliente.id != excepto_id)
    for d in q.all():
        d.principal = False

def crear_direccion(db: Session, cliente_id: str, datos: DireccionCreate):
    perfil = obtener_perfil(db, cliente_id)
    hay = db.query(DireccionCliente.id).filter(DireccionCliente.cliente_id == cliente_id).first()
    principal = datos.principal or not hay  # La primera dirección es la principal
    if principal:
        _desmarcar_principales(db, cliente_id)
    direccion = DireccionCliente(cliente_id=cliente_id, **datos.model_dump(exclude={"principal"}), principal=principal)
    db.add(direccion)
    if principal:
        perfil.direccion_envio_principal = datos.direccion
    db.commit()
    db.refresh(direccion)
    return direccion

def _direccion_propia(db: Session, cliente_id: str, direccion_id: int) -> DireccionCliente:
    d = db.query(DireccionCliente).filter(DireccionCliente.id == direccion_id, DireccionCliente.cliente_id == cliente_id).first()
    if not d:
        raise HTTPException(status_code=404, detail="Dirección no encontrada")
    return d

def actualizar_direccion(db: Session, cliente_id: str, direccion_id: int, datos: DireccionUpdate):
    d = _direccion_propia(db, cliente_id, direccion_id)
    cambios = datos.model_dump(exclude_unset=True)
    if cambios.get("principal"):
        _desmarcar_principales(db, cliente_id, excepto_id=d.id)
    for campo, valor in cambios.items():
        setattr(d, campo, valor)
    if d.principal:
        obtener_perfil(db, cliente_id).direccion_envio_principal = d.direccion
    db.commit()
    db.refresh(d)
    return d

def eliminar_direccion(db: Session, cliente_id: str, direccion_id: int):
    d = _direccion_propia(db, cliente_id, direccion_id)
    era_principal = d.principal
    db.delete(d)
    db.flush()
    if era_principal:
        otra = db.query(DireccionCliente).filter(DireccionCliente.cliente_id == cliente_id).order_by(DireccionCliente.id).first()
        perfil = obtener_perfil(db, cliente_id)
        if otra:
            otra.principal = True
            perfil.direccion_envio_principal = otra.direccion
        else:
            perfil.direccion_envio_principal = None
    db.commit()
    return {"status": "success", "message": "Dirección eliminada"}

# ----------------------------------------------------- promociones (bot)
def destinatarios_promocion(db: Session, nivel_minimo: Optional[str] = None, limit: int = 200):
    """Clientes con teléfono que aceptaron recibir promociones por WhatsApp."""
    perfiles = db.query(PerfilCliente).filter(
        PerfilCliente.recibir_promociones_whatsapp.is_(True), PerfilCliente.telefono.isnot(None)
    ).order_by(PerfilCliente.id).limit(max(1, min(limit, 1000))).all()
    orden = {"BRONCE": 0, "PLATA": 1, "ORO": 2}
    minimo = orden.get((nivel_minimo or "BRONCE").upper(), 0)
    salida = []
    for p in perfiles:
        nivel = calcular_nivel(p.puntos_historicos or 0)
        if orden[nivel] >= minimo:
            salida.append({"cliente_id": p.id, "telefono": p.telefono, "ciudad": p.ciudad, "nivel": nivel})
    return salida
