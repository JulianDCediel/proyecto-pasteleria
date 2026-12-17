from datetime import date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from db.session import get_db
from schemas.empleado import (
    EmpleadoCreate, EmpleadoUpdate, EmpleadoResponse, EmpleadoConPagos, RetiroEmpleado,
    SucursalCreate, SucursalUpdate, SucursalResponse, SucursalPublica,
    DiaNoLaborableCreate, DiaNoLaborableResponse, CalendarioEntregas,
    PagoNominaCreate, PagoNominaResponse, CalculoNomina, ResumenNomina,
)
from services import empleado_service as svc
from core.security import requerir_rol

router = APIRouter()

ADMIN = ["CEO", "GERENTE"]
NOMINA = ["CEO", "CONTADOR"]
PERSONAL = ["CEO", "GERENTE", "PASTELERA", "VENDEDOR", "CONTADOR"]

# ------------------------------------------------------------------ SUCURSALES
@router.post("/sucursales", response_model=SucursalResponse)
def crear_sucursal(sucursal: SucursalCreate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return svc.crear_sucursal(db, sucursal)

@router.get("/sucursales-publicas", response_model=List[SucursalPublica])
def sucursales_publicas(db: Session = Depends(get_db)):
    """Pública (para la tienda): sucursales abiertas donde se puede recoger un pedido."""
    return svc.obtener_sucursales(db, solo_activas=True)

@router.get("/sucursales-publicas/{sucursal_id}/calendario", response_model=CalendarioEntregas)
def calendario_entregas(
    sucursal_id: int, desde: Optional[date] = None, hasta: Optional[date] = None, db: Session = Depends(get_db)
):
    """Pública (para la tienda): días y horario de atención de la sucursal y fechas cerradas en el rango pedido
    (por defecto, los próximos 90 días). La tienda lo usa para deshabilitar fechas en el calendario."""
    desde = desde or date.today()
    hasta = hasta or (desde + timedelta(days=90))
    return svc.calendario_entregas(db, sucursal_id, desde, hasta)

@router.post("/dias-no-laborables", response_model=DiaNoLaborableResponse)
def crear_dia_no_laborable(datos: DiaNoLaborableCreate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    """Festivo o cierre especial. Sin sucursal_id aplica a todas. Los pedidos web no aceptan entregas esos días."""
    return svc.crear_dia_no_laborable(db, datos)

@router.get("/dias-no-laborables", response_model=List[DiaNoLaborableResponse])
def listar_dias_no_laborables(
    desde: Optional[date] = None, hasta: Optional[date] = None, sucursal_id: Optional[int] = None,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(PERSONAL))
):
    return svc.listar_dias_no_laborables(db, desde, hasta, sucursal_id)

@router.delete("/dias-no-laborables/{dia_id}")
def eliminar_dia_no_laborable(dia_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return svc.eliminar_dia_no_laborable(db, dia_id)

@router.get("/sucursales", response_model=List[SucursalResponse])
def listar_sucursales(solo_activas: bool = False, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(PERSONAL))):
    return svc.obtener_sucursales(db, solo_activas)

@router.get("/sucursales/{sucursal_id}", response_model=SucursalResponse)
def obtener_sucursal(sucursal_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(PERSONAL))):
    return svc.obtener_sucursal(db, sucursal_id)

@router.put("/sucursales/{sucursal_id}", response_model=SucursalResponse)
def actualizar_sucursal(sucursal_id: int, datos: SucursalUpdate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    """Editar datos de la sucursal o cerrarla (activa=false)."""
    return svc.actualizar_sucursal(db, sucursal_id, datos)

# ------------------------------------------------------------------- EMPLEADOS
@router.post("/empleados", response_model=EmpleadoResponse)
def crear_empleado(
    empleado: EmpleadoCreate, user_id: str,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))
):
    """user_id es el id del usuario en auth_service (se valida que exista). El documento es obligatorio para la nómina electrónica."""
    return svc.crear_perfil_empleado(db, empleado, user_id)

@router.get("/empleados", response_model=List[EmpleadoResponse])
def listar_empleados(
    q: Optional[str] = None, id_sucursal: Optional[int] = None, activo: Optional[bool] = None,
    skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN + ["CONTADOR"]))
):
    """CONTADOR también puede listar (lectura) para armar la nómina; crear/editar/retirar sigue siendo solo CEO/GERENTE."""
    return svc.obtener_perfiles(db, q, id_sucursal, activo, skip, limit)

@router.get("/empleados/{empleado_id}", response_model=EmpleadoConPagos)
def obtener_empleado(empleado_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return svc.obtener_empleado(db, empleado_id)

@router.put("/empleados/{empleado_id}", response_model=EmpleadoResponse)
def actualizar_empleado(empleado_id: int, datos: EmpleadoUpdate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return svc.actualizar_empleado(db, empleado_id, datos)

@router.post("/empleados/{empleado_id}/retirar", response_model=EmpleadoResponse)
def retirar_empleado(empleado_id: int, datos: RetiroEmpleado, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    """Desvincula al empleado conservando todo su historial de nómina."""
    return svc.retirar_empleado(db, empleado_id, datos)

@router.post("/empleados/{empleado_id}/reactivar", response_model=EmpleadoResponse)
def reactivar_empleado(empleado_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(ADMIN))):
    return svc.reactivar_empleado(db, empleado_id)

# ---------------------------------------------------------------------- NÓMINA
@router.post("/pagos/calcular", response_model=CalculoNomina)
def calcular_pago(datos: PagoNominaCreate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(NOMINA))):
    """Vista previa del pago (no guarda nada): salario, auxilio de transporte y aportes de ley."""
    return svc.previsualizar_pago(db, datos)

@router.post("/pagos", response_model=PagoNominaResponse)
def registrar_pago_nomina(datos: PagoNominaCreate, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(NOMINA))):
    """Solo empleado y periodo son obligatorios; el resto se calcula. Un empleado tiene un pago por periodo."""
    return svc.registrar_pago(db, datos)

@router.get("/pagos", response_model=List[PagoNominaResponse])
def listar_pagos(
    empleado_id: Optional[int] = None, periodo: Optional[str] = None, estado_dian: Optional[str] = None,
    skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(NOMINA))
):
    return svc.listar_pagos(db, empleado_id, periodo, estado_dian, skip, limit)

@router.get("/pagos/resumen/{periodo}", response_model=ResumenNomina)
def resumen_periodo(periodo: str, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(NOMINA))):
    """Costo de nómina de un periodo (AAAA-MM)."""
    return svc.resumen_periodo(db, periodo)

@router.get("/pagos/{pago_id}", response_model=PagoNominaResponse)
def obtener_pago(pago_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(NOMINA))):
    return svc.obtener_pago(db, pago_id)

@router.post("/pagos/{pago_id}/reintentar", response_model=PagoNominaResponse)
def reintentar_pago(pago_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(NOMINA))):
    """Reintenta el comprobante DIAN y el egreso en finanzas de un pago que quedó incompleto."""
    return svc.reintentar_pago(db, pago_id)

@router.get("/pagos/{pago_id}/comprobante")
def descargar_comprobante(pago_id: int, formato: str = "pdf", db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(PERSONAL))):
    """
    PDF o XML del comprobante de nómina en Base64. CEO y CONTADOR ven cualquiera;
    cada empleado solo puede descargar los suyos.
    """
    if usuario["rol"] not in NOMINA:
        pago = svc.obtener_pago(db, pago_id)
        propio = svc.obtener_empleado_por_usuario(db, usuario["id"])
        if not propio or pago.empleado_id != propio.id:
            raise HTTPException(status_code=403, detail="Solo puedes descargar tus propios comprobantes")
    return svc.obtener_comprobante_nomina(db, pago_id, formato)

@router.get("/mis-pagos", response_model=List[PagoNominaResponse])
def mis_pagos(db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(PERSONAL))):
    """Los pagos de nómina del empleado autenticado."""
    propio = svc.obtener_empleado_por_usuario(db, usuario["id"])
    if not propio:
        raise HTTPException(status_code=404, detail="Tu usuario no tiene un perfil de empleado")
    return svc.listar_pagos(db, empleado_id=propio.id, limit=200)
