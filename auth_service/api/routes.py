import logging
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse
from fastapi.security import OAuth2PasswordRequestForm
from jose import jwt, JWTError
from sqlalchemy.orm import Session

from core.config import settings
from core.correo import enviar_correo, nombre_tienda
from core import throttle
from core.security import (
    verify_password, create_access_token,
    obtener_usuario_actual, requerir_rol, requerir_clave_interna, crear_token_recuperacion, huella_password, get_password_hash,
)
from db.session import get_db
from models.user import Usuario, RolEnum
from schemas.user import (
    UserCreate, UserUpdate, PerfilUpdate, RegistroPublico, UserResponse, Token, RefreshRequest, CambiarPassword,
    RecuperarPassword, ResetearPassword, ClienteExpressCreate, ClienteBusqueda, CorreoInterno, ContactoClienteUpdate,
)
from services import user_service as svc

logger = logging.getLogger("auth")
router = APIRouter()

ADMIN = ["CEO", "GERENTE"]
STAFF_POS = ["CEO", "GERENTE", "VENDEDOR"]

def _tokens(db: Session, user: Usuario) -> dict:
    return {
        "access_token": create_access_token(subject=user.id, extra_data={"rol": user.rol.value, "id_sucursal": user.id_sucursal}),
        "refresh_token": svc.emitir_refresh_token(db, user),
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    }

def _enviar_enlace(email: str, asunto: str, intro: str, token: str):
    enlace = f"{settings.FRONTEND_URL}/resetear?token={token}"
    enviar_correo(email, asunto, f"{intro}\n\nEste enlace vence en 15 minutos:\n{enlace}\n\nSi no fuiste tú, ignora este mensaje.")

# ================================================================ REGISTRO
@router.post("/register", response_model=UserResponse, responses={202: {"description": "Cuenta de tienda física: se envió enlace de verificación al correo"}})
def register(datos: RegistroPublico, db: Session = Depends(get_db)):
    """Registro público: siempre crea un CLIENTE (rol y sucursal no se aceptan)."""
    user_in = UserCreate(email=datos.email, password=datos.password, telefono=datos.telefono, nombre=datos.nombre, rol=RolEnum.CLIENTE,
                         tipo_documento=datos.tipo_documento, numero_documento=datos.numero_documento)
    user = svc.get_user_by_email(db, email=user_in.email)
    
    if user:
        if user.es_fantasma:
            # La cuenta la creó el cajero. NO se toca hasta que el dueño del correo lo confirme:
            # se envía un enlace al correo y la clave se define con /resetear-password.
            tienda = nombre_tienda()
            _enviar_enlace(user.email, f"Activa tu cuenta en {tienda}", f"Ya tienes una cuenta creada en {tienda}. Define tu contraseña para activarla.", crear_token_recuperacion(user.email, user.hashed_password))
            return JSONResponse(
                status_code=202,
                content={
                    "status": "verificacion_requerida",
                    "message": "Ya tienes una cuenta creada en tienda. Te enviamos un enlace al correo para activarla y definir tu contraseña.",
                },
            )
        raise HTTPException(status_code=400, detail="El email ya está registrado")
    
    return svc.create_user(db=db, user_in=user_in)

# ============================================================ SESIÓN
@router.post("/login", response_model=Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    throttle.verificar_no_bloqueado(form_data.username)
    user = svc.get_user_by_email(db, email=form_data.username) 
    
    # Se valida user.hashed_password por si es un cliente fantasma sin clave
    if not user or not user.hashed_password or not verify_password(form_data.password, user.hashed_password):
        throttle.registrar_fallo(form_data.username)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email o contraseña incorrectos",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Usuario inactivo")

    throttle.limpiar_fallos(form_data.username)
    return _tokens(db, user)

@router.post("/refresh", response_model=Token)
def refrescar_sesion(datos: RefreshRequest, db: Session = Depends(get_db)):
    """Cambia un refresh token por un access token y un refresh token NUEVOS (el anterior queda inservible).
    Si el usuario fue desactivado, o el token ya se usó, falla."""
    user = svc.rotar_refresh_token(db, datos.refresh_token)
    return _tokens(db, user)

@router.post("/logout")
def cerrar_sesion(datos: RefreshRequest, db: Session = Depends(get_db)):
    """Cierra esta sesión: su refresh token deja de servir. (El access token vence solo, en máximo 8 horas.)"""
    svc.revocar_refresh(db, datos.refresh_token)
    return {"status": "success", "message": "Sesión cerrada"}

@router.post("/logout-todas")
def cerrar_todas_las_sesiones(db: Session = Depends(get_db), actual: dict = Depends(obtener_usuario_actual)):
    """Cierra la sesión en todos los dispositivos."""
    n = svc.revocar_todos_los_refresh(db, UUID(actual["id"]))
    return {"status": "success", "sesiones_cerradas": n}

@router.get("/me", response_model=UserResponse)
def mi_cuenta(db: Session = Depends(get_db), actual: dict = Depends(obtener_usuario_actual)):
    return svc.get_user_by_id(db, actual["id"])

@router.put("/me", response_model=UserResponse)
def actualizar_mi_cuenta(datos: PerfilUpdate, db: Session = Depends(get_db), actual: dict = Depends(obtener_usuario_actual)):
    usuario = svc.get_user_by_id(db, actual["id"])
    for campo, valor in datos.model_dump(exclude_unset=True).items():
        if campo == "numero_documento":
            valor = (valor or "").strip() or None
        setattr(usuario, campo, valor)
    if usuario.numero_documento and not usuario.tipo_documento:
        usuario.tipo_documento = "CC"
    if not usuario.numero_documento:
        usuario.tipo_documento = None
    db.commit()
    db.refresh(usuario)
    return usuario

# ======================================================= ADMINISTRACIÓN DE USUARIOS
@router.post("/usuarios", response_model=UserResponse)
def crear_usuario_personal(datos: UserCreate, db: Session = Depends(get_db), admin: dict = Depends(requerir_rol(ADMIN))):
    """CEO crea cualquier rol. GERENTE solo puede crear CONTADOR, PASTELERA, VENDEDOR o CLIENTE."""
    if admin["rol"] == "GERENTE" and datos.rol in (RolEnum.CEO, RolEnum.GERENTE):
        raise HTTPException(status_code=403, detail="Un GERENTE no puede crear CEO ni GERENTE")
    if svc.get_user_by_email(db, email=datos.email):
        raise HTTPException(status_code=400, detail="El email ya está registrado")
    svc.exigir_sucursal_si_aplica(datos.rol, datos.id_sucursal)
    return svc.create_user(db=db, user_in=datos)

@router.get("/clientes/buscar", response_model=List[ClienteBusqueda])
def buscar_clientes(
    q: str = Query(..., min_length=3, description="Nombre, correo o teléfono (mínimo 3 caracteres)"),
    limit: int = 15,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(STAFF_POS))
):
    """Para el POS: encuentra a un cliente por nombre, correo o teléfono. Solo devuelve datos de contacto."""
    logger.info("Búsqueda de clientes por %s (rol %s)", usuario["id"], usuario["rol"])
    return svc.buscar_clientes(db, q, limit)

@router.get("/usuarios", response_model=List[UserResponse])
def listar_usuarios(
    q: Optional[str] = None, rol: Optional[RolEnum] = None, activo: Optional[bool] = None,
    skip: int = 0, limit: int = 50,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))
):
    """Buscar por correo, nombre o teléfono; filtrar por rol y estado."""
    return svc.listar_usuarios(db, q, rol, activo, skip, limit)

@router.get("/usuarios/{usuario_id}", response_model=UserResponse)
def obtener_usuario(usuario_id: str, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return svc.get_user_by_id(db, usuario_id)

@router.put("/usuarios/{usuario_id}", response_model=UserResponse)
def actualizar_usuario(usuario_id: str, datos: UserUpdate, db: Session = Depends(get_db), admin: dict = Depends(requerir_rol(ADMIN))):
    """Editar nombre, teléfono, sucursal o rol. Un GERENTE no puede tocar CEO/GERENTE ni asignar esos roles."""
    return svc.actualizar_usuario(db, usuario_id, datos, admin)

@router.post("/usuarios/{usuario_id}/desactivar", response_model=UserResponse)
def desactivar_usuario(usuario_id: str, db: Session = Depends(get_db), admin: dict = Depends(requerir_rol(ADMIN))):
    """No puede iniciar sesión ni renovar su token. Su sesión actual vence con el access token (máx. 8 h)."""
    return svc.cambiar_estado_usuario(db, usuario_id, False, admin)

@router.post("/usuarios/{usuario_id}/reactivar", response_model=UserResponse)
def reactivar_usuario(usuario_id: str, db: Session = Depends(get_db), admin: dict = Depends(requerir_rol(ADMIN))):
    return svc.cambiar_estado_usuario(db, usuario_id, True, admin)

# ----------------------------------------------- Ruta interna (servicio a servicio)
@router.post("/internal/enviar-correo")
def enviar_correo_interno(datos: CorreoInterno, _: None = Depends(requerir_clave_interna)):
    """Otros servicios (p. ej. ventas) usan esta ruta para mandar correos reutilizando el SMTP de auth.
    Devuelve si el correo salió; nunca lanza, para no romper el flujo de quien lo invoca."""
    ok = enviar_correo(
        datos.destino, datos.asunto, datos.cuerpo,
        cuerpo_html=datos.cuerpo_html,
        adjunto_base64=datos.adjunto_base64,
        adjunto_nombre=datos.adjunto_nombre or "adjunto.pdf",
        adjunto_tipo=datos.adjunto_tipo or "application/pdf",
    )
    return {"enviado": ok}

@router.get("/internal/usuarios/{usuario_id}")
def obtener_contacto_usuario(usuario_id: str, db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    usuario = svc.get_user_by_id(db, usuario_id)
    return {
        "id": str(usuario.id),
        "nombre": usuario.nombre or usuario.email.split("@")[0],
        "email": usuario.email,
        "telefono": usuario.telefono,
        "tipo_documento": usuario.tipo_documento,
        "numero_documento": usuario.numero_documento,
        "rol": usuario.rol.value,
        "activo": usuario.is_active,
    }

@router.put("/internal/usuarios/{usuario_id}/contacto")
def actualizar_contacto_cliente(usuario_id: str, datos: ContactoClienteUpdate, db: Session = Depends(get_db),
                                _: None = Depends(requerir_clave_interna)):
    """El servicio de clientes sincroniza aquí el nombre y teléfono que el personal edita en el panel."""
    usuario = svc.actualizar_contacto_cliente(db, usuario_id, datos.model_dump(exclude_unset=True))
    return {"id": str(usuario.id), "nombre": usuario.nombre, "telefono": usuario.telefono,
            "tipo_documento": usuario.tipo_documento, "numero_documento": usuario.numero_documento}

@router.post("/internal/usuarios/{usuario_id}/anonimizar")
def anonimizar_cliente(usuario_id: str, db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    """Borra los datos personales de un cliente y cierra su cuenta. Sus pedidos siguen existiendo (contabilidad)."""
    svc.anonimizar_cliente(db, usuario_id)
    return {"status": "success"}

# --------------------------------------------------------- Punto de venta (POS)
@router.post("/cliente-express", response_model=UserResponse)
def crear_o_buscar_cliente_express(
    datos: ClienteExpressCreate, 
    db: Session = Depends(get_db),
    usuario_actual: dict = Depends(requerir_rol(STAFF_POS))
):
    """El cajero registra o actualiza rápido a un cliente (cuenta sin contraseña hasta que la reclame)."""
    return svc.upsert_cliente_fantasma(db=db, email=datos.email, telefono=datos.telefono, nombre=datos.nombre,
                                       tipo_documento=datos.tipo_documento, numero_documento=datos.numero_documento)

# ============================================================= CONTRASEÑAS
@router.post("/cambiar-password")
def cambiar_password(datos: CambiarPassword, db: Session = Depends(get_db), usuario_actual: dict = Depends(obtener_usuario_actual)):
    usuario = svc.get_user_by_id(db, usuario_actual["id"])
    if not usuario.hashed_password or not verify_password(datos.password_actual, usuario.hashed_password):
        raise HTTPException(status_code=400, detail="La contraseña actual es incorrecta")

    usuario.hashed_password = get_password_hash(datos.password_nueva)
    db.commit()
    svc.revocar_todos_los_refresh(db, usuario.id)  # Por seguridad, se cierran las demás sesiones
    return {"status": "success", "message": "Contraseña actualizada correctamente. Vuelve a iniciar sesión."}

@router.post("/recuperar-password")
def solicitar_recuperacion(datos: RecuperarPassword, db: Session = Depends(get_db)):
    usuario = svc.get_user_by_email(db, email=datos.email)
    
    # La respuesta es siempre la misma exista o no el correo (no revela qué cuentas existen)
    if usuario and usuario.is_active:
        tienda = nombre_tienda()
        _enviar_enlace(usuario.email, f"Recuperación de contraseña - {tienda}", f"Recibimos una solicitud para restablecer tu contraseña de {tienda}.", crear_token_recuperacion(usuario.email, usuario.hashed_password))
    return {"status": "success", "message": "Si el correo existe, enviaremos un enlace de recuperación."}

@router.post("/resetear-password")
def ejecutar_reset_password(datos: ResetearPassword, db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(datos.token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        if payload.get("tipo") != "recuperacion":
            raise HTTPException(status_code=400, detail="Token inválido para esta operación.")
        email_token = payload.get("sub")
    except JWTError:
        raise HTTPException(status_code=400, detail="El enlace ha caducado o es inválido. Solicita uno nuevo.")

    usuario = svc.get_user_by_email(db, email=email_token)
    if not usuario or not usuario.is_active:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    if payload.get("h") != huella_password(usuario.hashed_password):
        # La contraseña ya cambió desde que se pidió el enlace (por ejemplo, porque ya se usó)
        raise HTTPException(status_code=400, detail="Este enlace ya fue usado o no es válido. Solicita uno nuevo.")

    usuario.hashed_password = get_password_hash(datos.password_nueva)
    # Si una cuenta fantasma usa este flujo, asume el control de su cuenta
    if usuario.es_fantasma:
        usuario.es_fantasma = False
    db.commit()
    svc.revocar_todos_los_refresh(db, usuario.id)  # Quien robó una sesión pierde el acceso
    throttle.limpiar_fallos(usuario.email)
    
    return {"status": "success", "message": "Contraseña restaurada con éxito. Ya puedes iniciar sesión con tu nueva clave."}
