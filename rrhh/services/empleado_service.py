import logging
from datetime import date
from typing import Optional

import httpx
from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from core.config import settings
from models.empleado import PerfilEmpleado, Sucursal, PagoNomina, DiaNoLaborable
from schemas.empleado import (
    EmpleadoCreate, EmpleadoUpdate, RetiroEmpleado, SucursalCreate, SucursalUpdate, PagoNominaCreate,
    CalculoNomina, ResumenNomina, DiaNoLaborableCreate,
)
from services import nomina_dian

logger = logging.getLogger("rrhh")
LIMITE_MAXIMO = 200
HEADERS_INTERNOS = {"X-Internal-Key": settings.INTERNAL_API_KEY}

def _r(x) -> float:
    return round(float(x), 2)

# ------------------------------------------------------------------ sucursales
def crear_sucursal(db: Session, sucursal: SucursalCreate):
    db_sucursal = Sucursal(**sucursal.model_dump(), activa=True)
    db.add(db_sucursal)
    db.commit()
    db.refresh(db_sucursal)
    return db_sucursal

def obtener_sucursales(db: Session, solo_activas: bool = False):
    query = db.query(Sucursal)
    if solo_activas:
        query = query.filter(Sucursal.activa.isnot(False))
    return query.order_by(Sucursal.id).all()

def obtener_sucursal(db: Session, sucursal_id: int) -> Sucursal:
    s = db.query(Sucursal).filter(Sucursal.id == sucursal_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sucursal no encontrada")
    return s

def actualizar_sucursal(db: Session, sucursal_id: int, datos: SucursalUpdate):
    s = obtener_sucursal(db, sucursal_id)
    cambios = datos.model_dump(exclude_unset=True)
    apertura = cambios.get("hora_apertura", s.hora_apertura) or "08:00"
    cierre = cambios.get("hora_cierre", s.hora_cierre) or "20:00"
    if apertura >= cierre:
        raise HTTPException(status_code=400, detail="hora_apertura debe ser anterior a hora_cierre")
    for campo, valor in cambios.items():
        setattr(s, campo, valor)
    db.commit()
    db.refresh(s)
    return s

# ------------------------------------------------------- calendario de entregas
def crear_dia_no_laborable(db: Session, datos: DiaNoLaborableCreate) -> DiaNoLaborable:
    if datos.sucursal_id is not None:
        obtener_sucursal(db, datos.sucursal_id)
    existe = db.query(DiaNoLaborable.id).filter(
        DiaNoLaborable.fecha == datos.fecha, DiaNoLaborable.sucursal_id.is_(None) if datos.sucursal_id is None
        else DiaNoLaborable.sucursal_id == datos.sucursal_id
    ).first()
    if existe:
        raise HTTPException(status_code=409, detail="Esa fecha ya está marcada como no laborable")
    dia = DiaNoLaborable(**datos.model_dump())
    db.add(dia)
    db.commit()
    db.refresh(dia)
    return dia

def listar_dias_no_laborables(db: Session, desde: Optional[date] = None, hasta: Optional[date] = None,
                              sucursal_id: Optional[int] = None):
    query = db.query(DiaNoLaborable)
    if desde:
        query = query.filter(DiaNoLaborable.fecha >= desde)
    if hasta:
        query = query.filter(DiaNoLaborable.fecha <= hasta)
    if sucursal_id is not None:
        query = query.filter(or_(DiaNoLaborable.sucursal_id == sucursal_id, DiaNoLaborable.sucursal_id.is_(None)))
    return query.order_by(DiaNoLaborable.fecha).limit(500).all()

def eliminar_dia_no_laborable(db: Session, dia_id: int):
    dia = db.query(DiaNoLaborable).filter(DiaNoLaborable.id == dia_id).first()
    if not dia:
        raise HTTPException(status_code=404, detail="Día no encontrado")
    db.delete(dia)
    db.commit()
    return {"status": "success", "message": "Día eliminado"}

def calendario_entregas(db: Session, sucursal_id: int, desde: date, hasta: date) -> dict:
    """Días y horario de atención de una sucursal y las fechas cerradas en un rango (máx. 180 días)."""
    s = obtener_sucursal(db, sucursal_id)
    if not s.activa:
        raise HTTPException(status_code=404, detail="Sucursal no encontrada")
    if hasta < desde:
        raise HTTPException(status_code=400, detail="'hasta' debe ser posterior a 'desde'")
    if (hasta - desde).days > 180:
        raise HTTPException(status_code=400, detail="El rango máximo es de 180 días")
    cerradas = listar_dias_no_laborables(db, desde, hasta, sucursal_id)
    return {
        "sucursal_id": s.id,
        "dias_atencion": [int(d) for d in (s.dias_atencion or "0,1,2,3,4,5,6").split(",") if d != ""],
        "hora_apertura": s.hora_apertura or "08:00",
        "hora_cierre": s.hora_cierre or "20:00",
        "fechas_cerradas": [{"fecha": d.fecha, "motivo": d.motivo} for d in cerradas],
    }

# ------------------------------------------------------------------- empleados
def _verificar_usuario_en_auth(user_id: str):
    """El empleado debe corresponder a un usuario real del sistema (así puede iniciar sesión y ver su nómina)."""
    try:
        with httpx.Client() as client:
            res = client.get(f"{settings.AUTH_SERVICE_URL}/auth/internal/usuarios/{user_id}", headers=HEADERS_INTERNOS, timeout=5.0)
    except httpx.HTTPError as e:
        logger.warning("No se pudo validar el usuario %s en auth: %s", user_id, e)
        raise HTTPException(status_code=503, detail="No se pudo validar el usuario con auth_service. Intenta de nuevo.")
    if res.status_code == 404:
        raise HTTPException(status_code=400, detail="El user_id no corresponde a un usuario registrado en auth_service")
    if res.status_code != 200:
        raise HTTPException(status_code=502, detail="auth_service respondió con un error al validar el usuario")

def _exigir_documento_unico(db: Session, numero: str, excepto_id: Optional[int] = None):
    q = db.query(PerfilEmpleado.id).filter(PerfilEmpleado.numero_documento == numero)
    if excepto_id is not None:
        q = q.filter(PerfilEmpleado.id != excepto_id)
    if q.first():
        raise HTTPException(status_code=409, detail="Ya existe un empleado con ese número de documento")

def crear_perfil_empleado(db: Session, empleado: EmpleadoCreate, user_id: str):
    if db.query(PerfilEmpleado).filter(PerfilEmpleado.user_id == user_id).first():
        raise HTTPException(status_code=400, detail="El usuario ya tiene perfil.")
    _exigir_documento_unico(db, empleado.numero_documento)
    if empleado.id_sucursal is not None:
        obtener_sucursal(db, empleado.id_sucursal)
    _verificar_usuario_en_auth(user_id)

    db_empleado = PerfilEmpleado(user_id=user_id, **empleado.model_dump(), is_active=True)
    db.add(db_empleado)
    db.commit()
    db.refresh(db_empleado)
    return db_empleado

def obtener_empleado(db: Session, empleado_id: int) -> PerfilEmpleado:
    e = db.query(PerfilEmpleado).filter(PerfilEmpleado.id == empleado_id).first()
    if not e:
        raise HTTPException(status_code=404, detail="Empleado no encontrado")
    return e

def obtener_empleado_por_usuario(db: Session, user_id: str) -> Optional[PerfilEmpleado]:
    return db.query(PerfilEmpleado).filter(PerfilEmpleado.user_id == user_id).first()

def obtener_perfiles(db: Session, q: Optional[str] = None, id_sucursal: Optional[int] = None,
                     activo: Optional[bool] = None, skip: int = 0, limit: int = 100):
    query = db.query(PerfilEmpleado)
    if q:
        patron = f"%{q}%"
        query = query.filter(or_(PerfilEmpleado.nombres.ilike(patron), PerfilEmpleado.apellidos.ilike(patron),
                                 PerfilEmpleado.numero_documento.ilike(patron), PerfilEmpleado.cargo.ilike(patron)))
    if id_sucursal is not None:
        query = query.filter(PerfilEmpleado.id_sucursal == id_sucursal)
    if activo is not None:
        query = query.filter(PerfilEmpleado.is_active.is_(activo))
    return query.order_by(PerfilEmpleado.apellidos, PerfilEmpleado.nombres).offset(max(skip, 0)).limit(max(1, min(limit, LIMITE_MAXIMO))).all()

def actualizar_empleado(db: Session, empleado_id: int, datos: EmpleadoUpdate):
    e = obtener_empleado(db, empleado_id)
    cambios = datos.model_dump(exclude_unset=True)
    if cambios.get("numero_documento"):
        _exigir_documento_unico(db, cambios["numero_documento"], excepto_id=e.id)
    if cambios.get("id_sucursal") is not None:
        obtener_sucursal(db, cambios["id_sucursal"])
    for campo, valor in cambios.items():
        setattr(e, campo, valor)
    db.commit()
    db.refresh(e)
    return e

def retirar_empleado(db: Session, empleado_id: int, datos: RetiroEmpleado):
    """Desvincula al empleado sin borrar su historial de nómina."""
    e = obtener_empleado(db, empleado_id)
    e.is_active = False
    e.fecha_retiro = datos.fecha_retiro or date.today()
    e.motivo_retiro = datos.motivo
    db.commit()
    db.refresh(e)
    return e

def reactivar_empleado(db: Session, empleado_id: int):
    e = obtener_empleado(db, empleado_id)
    e.is_active = True
    e.fecha_retiro = None
    e.motivo_retiro = None
    db.commit()
    db.refresh(e)
    return e

# ------------------------------------------------------------------- nómina
def calcular_nomina(empleado: PerfilEmpleado, datos: PagoNominaCreate) -> CalculoNomina:
    """Calcula el pago de ley. Lo que el usuario envíe explícitamente se respeta."""
    salario = datos.salario_base if datos.salario_base is not None else empleado.salario
    if datos.auxilio_transporte is not None:
        auxilio = datos.auxilio_transporte
    else:
        # El auxilio de transporte aplica a quienes ganan hasta 2 salarios mínimos
        auxilio = settings.AUXILIO_TRANSPORTE if salario <= 2 * settings.SMMLV else 0.0
    salud = datos.aporte_salud if datos.aporte_salud is not None else salario * settings.PORCENTAJE_SALUD_EMPLEADO / 100
    pension = datos.aporte_pension if datos.aporte_pension is not None else salario * settings.PORCENTAJE_PENSION_EMPLEADO / 100
    devengado = salario + auxilio
    deducciones = salud + pension
    return CalculoNomina(
        empleado_id=empleado.id, periodo=datos.periodo,
        salario_base=_r(salario), auxilio_transporte=_r(auxilio), aporte_salud=_r(salud), aporte_pension=_r(pension),
        total_devengado=_r(devengado), total_deducciones=_r(deducciones), monto_neto=_r(devengado - deducciones),
    )

def _validar_periodo(periodo: str):
    if not nomina_dian.PERIODO_VALIDO.fullmatch(periodo or ""):
        raise HTTPException(status_code=400, detail="El periodo debe tener formato AAAA-MM (ej: 2026-10)")

def previsualizar_pago(db: Session, datos: PagoNominaCreate) -> CalculoNomina:
    _validar_periodo(datos.periodo)
    return calcular_nomina(obtener_empleado(db, datos.empleado_id), datos)

def _registrar_egreso_finanzas(pago: PagoNomina, empleado: PerfilEmpleado) -> bool:
    """Idempotente en finanzas (clave nomina:ID): reintentar no duplica el egreso."""
    datos = {
        "tipo": "EGRESO",
        "categoria": "PAGO_NOMINA",
        "monto": float(pago.monto_neto),
        "descripcion": f"Nómina: {empleado.nombres} {empleado.apellidos} ({pago.periodo})",
        "referencia_id": f"nomina_{pago.id}",
        "sucursal_id": empleado.id_sucursal,
        "metodo_pago": "TRANSFERENCIA",
        "clave_idempotencia": f"nomina:{pago.id}",
    }
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.FINANZAS_SERVICE_URL}/finanzas/registrar", json=datos, headers=HEADERS_INTERNOS, timeout=5.0)
            res.raise_for_status()
        return True
    except Exception as e:
        logger.warning("No se pudo registrar el egreso de nómina %s en finanzas: %s", pago.id, e)
        return False

def _completar_pago(db: Session, pago: PagoNomina, empleado: PerfilEmpleado):
    """Emite el comprobante DIAN y registra el egreso, solo lo que esté pendiente."""
    if not pago.numero_comprobante_dian:
        pago.intentos_dian = (pago.intentos_dian or 0) + 1
        cune, numero, error = nomina_dian.emitir_nomina(pago, empleado)
        if numero or cune:
            pago.cune, pago.numero_comprobante_dian = cune, numero
            pago.estado_dian, pago.error_dian = "EMITIDA", None
        else:
            pago.estado_dian, pago.error_dian = "ERROR", error
    if not pago.registrado_finanzas and _registrar_egreso_finanzas(pago, empleado):
        pago.registrado_finanzas = True
    db.commit()
    db.refresh(pago)

def registrar_pago(db: Session, pago_data: PagoNominaCreate):
    _validar_periodo(pago_data.periodo)
    empleado = obtener_empleado(db, pago_data.empleado_id)
    if not empleado.is_active:
        raise HTTPException(status_code=400, detail="El empleado está retirado: no se le puede registrar un pago")
    if db.query(PagoNomina.id).filter(PagoNomina.empleado_id == empleado.id, PagoNomina.periodo == pago_data.periodo).first():
        raise HTTPException(status_code=409, detail=f"Ya existe un pago de nómina de {pago_data.periodo} para este empleado")

    calculo = calcular_nomina(empleado, pago_data)
    if calculo.monto_neto <= 0:
        raise HTTPException(status_code=400, detail="El neto a pagar debe ser mayor a 0")

    db_pago = PagoNomina(
        empleado_id=empleado.id, periodo=pago_data.periodo, salario_base=calculo.salario_base,
        auxilio_transporte=calculo.auxilio_transporte, aporte_salud=calculo.aporte_salud,
        aporte_pension=calculo.aporte_pension, monto_neto=calculo.monto_neto, estado_dian="SIN_EMITIR",
    )
    db.add(db_pago)
    db.commit()  # El pago queda guardado antes de llamar a Factus y a finanzas
    db.refresh(db_pago)
    _completar_pago(db, db_pago, empleado)
    return db_pago

def reintentar_pago(db: Session, pago_id: int):
    """Reintenta lo pendiente de un pago: el comprobante DIAN (por ejemplo tras completar el documento del empleado) y el egreso."""
    pago = obtener_pago(db, pago_id)
    _completar_pago(db, pago, pago.empleado)
    return pago

def obtener_pago(db: Session, pago_id: int) -> PagoNomina:
    pago = db.query(PagoNomina).filter(PagoNomina.id == pago_id).first()
    if not pago:
        raise HTTPException(status_code=404, detail="Pago no encontrado")
    return pago

def listar_pagos(db: Session, empleado_id: Optional[int] = None, periodo: Optional[str] = None,
                 estado_dian: Optional[str] = None, skip: int = 0, limit: int = 100):
    query = db.query(PagoNomina)
    if empleado_id is not None:
        query = query.filter(PagoNomina.empleado_id == empleado_id)
    if periodo:
        query = query.filter(PagoNomina.periodo == periodo)
    if estado_dian:
        query = query.filter(PagoNomina.estado_dian == estado_dian.upper())
    return query.order_by(PagoNomina.id.desc()).offset(max(skip, 0)).limit(max(1, min(limit, LIMITE_MAXIMO))).all()

def resumen_periodo(db: Session, periodo: str) -> ResumenNomina:
    _validar_periodo(periodo)
    n, base, aux, desc, neto = db.query(
        func.count(PagoNomina.id), func.coalesce(func.sum(PagoNomina.salario_base), 0.0),
        func.coalesce(func.sum(PagoNomina.auxilio_transporte), 0.0),
        func.coalesce(func.sum(PagoNomina.aporte_salud + PagoNomina.aporte_pension), 0.0),
        func.coalesce(func.sum(PagoNomina.monto_neto), 0.0),
    ).filter(PagoNomina.periodo == periodo).one()
    sin_dian = db.query(PagoNomina).filter(PagoNomina.periodo == periodo, PagoNomina.numero_comprobante_dian.is_(None)).count()
    return ResumenNomina(periodo=periodo, pagos=n, total_devengado=_r(base + aux), total_deducciones=_r(desc),
                         total_neto=_r(neto), sin_comprobante_dian=sin_dian)

def obtener_comprobante_nomina(db: Session, pago_id: int, formato: str = "pdf"):
    if formato not in ("pdf", "xml"):
        raise HTTPException(status_code=400, detail="formato debe ser 'pdf' o 'xml'")
    pago = obtener_pago(db, pago_id)
    if not pago.numero_comprobante_dian:
        raise HTTPException(status_code=400, detail="Este pago no tiene comprobante DIAN asociado.")
    # Los comprobantes simulados nunca existen en Factus: se generan localmente
    if pago.numero_comprobante_dian.startswith(nomina_dian.PREFIJO_SIMULADO):
        return nomina_dian.comprobante_simulado(pago, formato)
    try:
        return nomina_dian.descargar_comprobante_real(pago.numero_comprobante_dian, formato)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Error descargando comprobante: {e}")
