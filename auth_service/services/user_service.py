from datetime import datetime, timedelta
from typing import Optional
from uuid import UUID, uuid4
from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from models.user import Usuario, RolEnum, RefreshToken
from schemas.user import UserCreate, UserUpdate
from core.security import get_password_hash, create_refresh_token, decodificar_refresh_token

LIMITE_MAXIMO = 200

# ------------------------------------------------------------------ sesiones
def emitir_refresh_token(db: Session, user: Usuario) -> str:
    jti = uuid4().hex
    token, expira = create_refresh_token(user.id, jti)
    db.add(RefreshToken(jti=jti, usuario_id=user.id, expira=expira))
    # Limpieza ocasional de los vencidos para que la tabla no crezca sin fin
    db.query(RefreshToken).filter(RefreshToken.expira < datetime.utcnow() - timedelta(days=1)).delete(synchronize_session=False)
    db.commit()
    return token

def revocar_todos_los_refresh(db: Session, usuario_id) -> int:
    n = db.query(RefreshToken).filter(RefreshToken.usuario_id == usuario_id, RefreshToken.revocado.is_(False)).update({"revocado": True})
    db.commit()
    return n

def revocar_refresh(db: Session, token: str):
    """Cierra esa sesión. Si el token ya no es válido, se ignora (cerrar sesión nunca debe fallar)."""
    try:
        _, jti = decodificar_refresh_token(token)
    except HTTPException:
        return
    db.query(RefreshToken).filter(RefreshToken.jti == jti).update({"revocado": True})
    db.commit()

def rotar_refresh_token(db: Session, token: str) -> Usuario:
    """Valida un refresh token y lo CONSUME (no se puede usar dos veces). Devuelve el usuario para emitir uno nuevo.
    Si llega uno ya usado, es señal de robo: se cierran todas las sesiones de esa persona."""
    usuario_id, jti = decodificar_refresh_token(token)
    fila = db.query(RefreshToken).filter(RefreshToken.jti == jti).first()
    if not fila or str(fila.usuario_id) != usuario_id or fila.expira < datetime.utcnow():
        raise HTTPException(status_code=401, detail="Refresh token inválido o expirado")
    if fila.revocado:
        revocar_todos_los_refresh(db, fila.usuario_id)
        raise HTTPException(status_code=401, detail="Esta sesión ya fue cerrada. Inicia sesión de nuevo.")
    fila.revocado = True
    db.commit()
    usuario = get_user_by_id(db, usuario_id)
    if not usuario.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo")
    return usuario

def get_user_by_email(db: Session, email: str):
    # El correo no distingue mayúsculas: Ana@x.com y ana@x.com son la misma cuenta
    return db.query(Usuario).filter(func.lower(Usuario.email) == email.strip().lower()).first()

def get_user_by_id(db: Session, usuario_id: str) -> Usuario:
    try:
        uid = UUID(str(usuario_id))
    except ValueError:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    usuario = db.query(Usuario).filter(Usuario.id == uid).first()
    if not usuario:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return usuario

def create_user(db: Session, user_in: UserCreate):
    db_user = Usuario(
        email=user_in.email.strip().lower(),
        nombre=user_in.nombre,
        hashed_password=get_password_hash(user_in.password),
        telefono=user_in.telefono,
        tipo_documento=(user_in.tipo_documento or "CC") if (user_in.numero_documento or "").strip() else None,
        numero_documento=(user_in.numero_documento or "").strip() or None,
        rol=user_in.rol,
        id_sucursal=user_in.id_sucursal,
        es_fantasma=False # Si se registra por la web, no es fantasma
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def listar_usuarios(db: Session, q: Optional[str] = None, rol: Optional[RolEnum] = None,
                    activo: Optional[bool] = None, skip: int = 0, limit: int = 50):
    query = db.query(Usuario)
    if q:
        patron = f"%{q}%"
        query = query.filter(or_(Usuario.email.ilike(patron), Usuario.nombre.ilike(patron), Usuario.telefono.ilike(patron)))
    if rol:
        query = query.filter(Usuario.rol == rol)
    if activo is not None:
        query = query.filter(Usuario.is_active.is_(activo))
    return query.order_by(Usuario.email).offset(max(skip, 0)).limit(max(1, min(limit, LIMITE_MAXIMO))).all()

ROLES_CON_SUCURSAL = (RolEnum.VENDEDOR, RolEnum.PASTELERA)

def exigir_sucursal_si_aplica(rol: RolEnum, id_sucursal: Optional[int]):
    """El personal de tienda y cocina trabaja en UNA sucursal: sin ella no podría operar (ni se podría aislar)."""
    if rol in ROLES_CON_SUCURSAL and id_sucursal is None:
        raise HTTPException(status_code=400, detail=f"Un usuario {rol.value} debe tener id_sucursal asignada")

def buscar_clientes(db: Session, q: str, limit: int = 15):
    """Clientes por nombre, correo o teléfono (el teléfono se compara solo por sus dígitos)."""
    patron = f"%{q.strip()}%"
    condiciones = [Usuario.email.ilike(patron), Usuario.nombre.ilike(patron), Usuario.telefono.ilike(patron),
                   Usuario.numero_documento.ilike(patron)]
    digitos = "".join(c for c in q if c.isdigit())
    if len(digitos) >= 3:
        condiciones.append(func.regexp_replace(Usuario.telefono, r"\D", "", "g").like(f"%{digitos}%"))
    return (db.query(Usuario).filter(Usuario.rol == RolEnum.CLIENTE, Usuario.is_active.is_(True), or_(*condiciones))
            .order_by(Usuario.nombre, Usuario.email).limit(max(1, min(limit, 30))).all())

def _exigir_permiso_sobre(admin: dict, objetivo: Usuario, nuevo_rol: Optional[RolEnum] = None):
    """El CEO administra a todos. El GERENTE no puede tocar ni crear CEO/GERENTE."""
    if admin["rol"] == "CEO":
        return
    protegidos = (RolEnum.CEO, RolEnum.GERENTE)
    if objetivo.rol in protegidos or (nuevo_rol in protegidos):
        raise HTTPException(status_code=403, detail="Un GERENTE no puede administrar usuarios CEO ni GERENTE")

def actualizar_usuario(db: Session, usuario_id: str, datos: UserUpdate, admin: dict) -> Usuario:
    usuario = get_user_by_id(db, usuario_id)
    cambios = datos.model_dump(exclude_unset=True)
    _exigir_permiso_sobre(admin, usuario, cambios.get("rol"))
    if str(usuario.id) == admin["id"] and "rol" in cambios and cambios["rol"] != usuario.rol:
        raise HTTPException(status_code=400, detail="No puedes cambiar tu propio rol")
    exigir_sucursal_si_aplica(cambios.get("rol", usuario.rol), cambios.get("id_sucursal", usuario.id_sucursal))
    for campo, valor in cambios.items():
        setattr(usuario, campo, valor)
    db.commit()
    db.refresh(usuario)
    return usuario

def cambiar_estado_usuario(db: Session, usuario_id: str, activo: bool, admin: dict) -> Usuario:
    usuario = get_user_by_id(db, usuario_id)
    _exigir_permiso_sobre(admin, usuario)
    if str(usuario.id) == admin["id"]:
        raise HTTPException(status_code=400, detail="No puedes desactivarte a ti mismo")
    if not activo and usuario.rol == RolEnum.CEO:
        # Nunca debe quedarse el sistema sin un CEO activo
        activos = db.query(Usuario).filter(Usuario.rol == RolEnum.CEO, Usuario.is_active.is_(True), Usuario.id != usuario.id).count()
        if activos == 0:
            raise HTTPException(status_code=400, detail="No se puede desactivar al único CEO activo")
    usuario.is_active = activo
    db.commit()
    if not activo:
        revocar_todos_los_refresh(db, usuario.id)  # No podrá renovar su sesión
    db.refresh(usuario)
    return usuario

def _obtener_cliente(db: Session, usuario_id: str) -> Usuario:
    usuario = get_user_by_id(db, usuario_id)
    if usuario.rol != RolEnum.CLIENTE:
        raise HTTPException(status_code=400, detail="Esta acción solo aplica a cuentas de clientes")
    return usuario

def actualizar_contacto_cliente(db: Session, usuario_id: str, cambios: dict) -> Usuario:
    """Nombre, teléfono y documento del cliente; un texto vacío borra el dato."""
    usuario = _obtener_cliente(db, usuario_id)
    for campo in ("nombre", "telefono", "tipo_documento", "numero_documento"):
        if campo in cambios:
            valor = (cambios[campo] or "").strip()
            setattr(usuario, campo, valor or None)
    if not usuario.numero_documento:
        usuario.tipo_documento = None
    db.commit()
    db.refresh(usuario)
    return usuario

def anonimizar_cliente(db: Session, usuario_id: str) -> None:
    """Derecho de supresión (Ley 1581): se borran correo, nombre, teléfono y contraseña y la cuenta queda cerrada.
    La fila se conserva para que los pedidos y facturas sigan apuntando a un cliente válido.
    El correo queda libre por si la persona se vuelve a registrar."""
    usuario = _obtener_cliente(db, usuario_id)
    usuario.email = f"eliminado-{usuario.id}@example.com"  # dominio reservado: nunca recibe correos
    usuario.nombre = "Cliente eliminado"
    usuario.telefono = None
    usuario.tipo_documento = None
    usuario.numero_documento = None
    usuario.hashed_password = None
    usuario.is_active = False
    db.commit()
    revocar_todos_los_refresh(db, usuario.id)

# --- FUNCIÓN UPSERT PARA EL CAJERO ---
def upsert_cliente_fantasma(db: Session, email: str, telefono: str, nombre: str,
                            tipo_documento: Optional[str] = None, numero_documento: Optional[str] = None):
    usuario = get_user_by_email(db, email)
    numero_documento = (numero_documento or "").strip() or None

    if usuario:
        if numero_documento:
            usuario.tipo_documento = tipo_documento or "CC"
            usuario.numero_documento = numero_documento
        # El usuario ya existía (sea fantasma o del E-commerce): se actualizan sus datos si el cajero los dio.
        if telefono: 
            usuario.telefono = telefono
        if nombre: 
            usuario.nombre = nombre
        db.commit()
        db.refresh(usuario)
        return usuario
        
    # Si no existía, lo creamos de forma silenciosa y sin contraseña
    db_user = Usuario(
        email=email.strip().lower(),
        nombre=nombre,
        telefono=telefono,
        tipo_documento=(tipo_documento or "CC") if numero_documento else None,
        numero_documento=numero_documento,
        hashed_password=None, 
        rol=RolEnum.CLIENTE,
        es_fantasma=True 
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user
