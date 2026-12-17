from pydantic import BaseModel, Field, model_validator
from typing import Optional, List, Literal
from datetime import datetime, date

# ------------------------------------------------------------------ sucursales
_HORA = r"^([01]\d|2[0-3]):[0-5]\d$"
_DIAS = r"^[0-6](,[0-6]){0,6}$"

def _validar_horario(apertura, cierre):
    if apertura and cierre and apertura >= cierre:
        raise ValueError("hora_apertura debe ser anterior a hora_cierre")

class SucursalCreate(BaseModel):
    nombre: str = Field(..., min_length=2)
    direccion: Optional[str] = None
    ciudad: Optional[str] = None
    telefono: Optional[str] = None
    dias_atencion: str = Field(default="0,1,2,3,4,5,6", pattern=_DIAS, description="Días abiertos: 0=lunes ... 6=domingo")
    hora_apertura: str = Field(default="08:00", pattern=_HORA)
    hora_cierre: str = Field(default="20:00", pattern=_HORA)

    @model_validator(mode="after")
    def _horario(self):
        _validar_horario(self.hora_apertura, self.hora_cierre)
        return self

class SucursalUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=2)
    direccion: Optional[str] = None
    ciudad: Optional[str] = None
    telefono: Optional[str] = None
    activa: Optional[bool] = None
    dias_atencion: Optional[str] = Field(default=None, pattern=_DIAS)
    hora_apertura: Optional[str] = Field(default=None, pattern=_HORA)
    hora_cierre: Optional[str] = Field(default=None, pattern=_HORA)

    @model_validator(mode="after")
    def _horario(self):
        _validar_horario(self.hora_apertura, self.hora_cierre)
        return self

class SucursalPublica(BaseModel):
    """Lo que se muestra al público de cada sucursal."""
    id: int
    nombre: str
    direccion: Optional[str] = None
    ciudad: Optional[str] = None
    telefono: Optional[str] = None
    dias_atencion: Optional[str] = "0,1,2,3,4,5,6"
    hora_apertura: Optional[str] = "08:00"
    hora_cierre: Optional[str] = "20:00"
    class Config:
        from_attributes = True

class SucursalResponse(SucursalCreate):
    id: int
    activa: Optional[bool] = True
    class Config:
        from_attributes = True

class DiaNoLaborableCreate(BaseModel):
    fecha: date
    motivo: str = Field(..., min_length=3, max_length=120)
    sucursal_id: Optional[int] = Field(default=None, description="Vacío = aplica a todas las sucursales")

class DiaNoLaborableResponse(DiaNoLaborableCreate):
    id: int
    class Config:
        from_attributes = True

class FechaCerrada(BaseModel):
    fecha: date
    motivo: str

class CalendarioEntregas(BaseModel):
    """Lo que necesita la tienda para armar el calendario de una sucursal."""
    sucursal_id: int
    dias_atencion: List[int]
    hora_apertura: str
    hora_cierre: str
    fechas_cerradas: List[FechaCerrada]

# --------------------------------------------------------------------- nómina
class PagoNominaCreate(BaseModel):
    """Solo empleado y periodo son obligatorios: lo demás se calcula (salario, auxilio y aportes de ley).
    Si envías un valor, se respeta el tuyo."""
    empleado_id: int
    periodo: str = Field(..., description="AAAA-MM, ej: 2026-10")
    salario_base: Optional[float] = Field(default=None, gt=0)
    auxilio_transporte: Optional[float] = Field(default=None, ge=0)
    aporte_salud: Optional[float] = Field(default=None, ge=0)
    aporte_pension: Optional[float] = Field(default=None, ge=0)

class CalculoNomina(BaseModel):
    empleado_id: int
    periodo: str
    salario_base: float
    auxilio_transporte: float
    aporte_salud: float
    aporte_pension: float
    total_devengado: float
    total_deducciones: float
    monto_neto: float

class PagoNominaResponse(BaseModel):
    id: int
    empleado_id: int
    periodo: str
    salario_base: float
    auxilio_transporte: float
    aporte_salud: float
    aporte_pension: float
    monto_neto: float
    fecha_pago: datetime
    cune: Optional[str] = None
    numero_comprobante_dian: Optional[str] = None
    estado_dian: Optional[str] = None
    error_dian: Optional[str] = None
    registrado_finanzas: bool
    class Config:
        from_attributes = True

class ResumenNomina(BaseModel):
    periodo: str
    pagos: int
    total_devengado: float
    total_deducciones: float
    total_neto: float
    sin_comprobante_dian: int

# ------------------------------------------------------------------ empleados
class EmpleadoCreate(BaseModel):
    nombres: str = Field(..., min_length=1)
    apellidos: str = Field(..., min_length=1)
    tipo_documento: Literal["CC", "CE", "PASAPORTE", "TI"] = "CC"
    numero_documento: str = Field(..., min_length=5, max_length=20)
    email: Optional[str] = None
    telefono: Optional[str] = None
    cargo: str = Field(..., min_length=2)
    salario: float = Field(..., gt=0)
    tipo_contrato: str = Field(..., min_length=2)
    eps: Optional[str] = None
    arl: Optional[str] = None
    fecha_ingreso: Optional[date] = None
    tipo_trabajador: str = "01"
    subtipo_trabajador: str = "00"
    municipio: str = "11001"
    id_sucursal: Optional[int] = None

class EmpleadoUpdate(BaseModel):
    nombres: Optional[str] = Field(default=None, min_length=1)
    apellidos: Optional[str] = Field(default=None, min_length=1)
    tipo_documento: Optional[Literal["CC", "CE", "PASAPORTE", "TI"]] = None
    numero_documento: Optional[str] = Field(default=None, min_length=5, max_length=20)
    email: Optional[str] = None
    telefono: Optional[str] = None
    cargo: Optional[str] = Field(default=None, min_length=2)
    salario: Optional[float] = Field(default=None, gt=0)
    tipo_contrato: Optional[str] = None
    eps: Optional[str] = None
    arl: Optional[str] = None
    fecha_ingreso: Optional[date] = None
    municipio: Optional[str] = None
    id_sucursal: Optional[int] = None

class RetiroEmpleado(BaseModel):
    fecha_retiro: Optional[date] = None
    motivo: str = Field(..., min_length=3)

class EmpleadoResponse(BaseModel):
    id: int
    user_id: str
    nombres: str
    apellidos: str
    tipo_documento: Optional[str] = None
    numero_documento: Optional[str] = None
    email: Optional[str] = None
    telefono: Optional[str] = None
    cargo: str
    salario: float
    tipo_contrato: str
    eps: Optional[str] = None
    arl: Optional[str] = None
    fecha_ingreso: Optional[date] = None
    fecha_retiro: Optional[date] = None
    motivo_retiro: Optional[str] = None
    tipo_trabajador: str
    subtipo_trabajador: str
    municipio: str
    id_sucursal: Optional[int] = None
    is_active: bool
    class Config:
        from_attributes = True

class EmpleadoConPagos(EmpleadoResponse):
    pagos: List[PagoNominaResponse] = []
