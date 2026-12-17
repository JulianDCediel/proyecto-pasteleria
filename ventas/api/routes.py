from datetime import date, datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from models.ventas import Pedido, DetallePedido
from db.session import get_db
from schemas.ventas import (
    PedidoCreate, ConfirmacionPago, PedidoResponse, PedidoDetalleCompleto, PedidoListado,
    CambioEstado, AnulacionPedido, HistorialEstadoResponse, EntregaUpdate,
    AbrirCaja, CerrarCaja, TurnoCajaResponse, TableroCocina,
)
from services import ventas_service, reportes_service, sincronizacion, caja_service, produccion_service
from services import integraciones as integ
from core.security import requerir_rol, requerir_clave_interna
from core.config import settings

router = APIRouter()

ADMIN = ["CEO", "GERENTE"]
ROLES_PERSONAL = ["CEO", "GERENTE", "VENDEDOR", "CONTADOR"]
ROLES_COCINA = ["CEO", "GERENTE", "VENDEDOR", "PASTELERA"]
ROLES_TODOS = ROLES_PERSONAL + ["CLIENTE", "PASTELERA"]

# El personal de tienda y cocina solo opera en SU sucursal (la del token). Administración y contabilidad ven todas.
ROLES_DE_SUCURSAL = {"VENDEDOR", "PASTELERA"}

def _sucursal_del_usuario(usuario: dict) -> Optional[int]:
    """Sucursal a la que está confinado el usuario, o None si puede ver todas."""
    if usuario["rol"] not in ROLES_DE_SUCURSAL:
        return None
    if usuario.get("id_sucursal") is None:
        raise HTTPException(status_code=403, detail="Tu usuario no tiene una sucursal asignada. Pide a un administrador que te la asigne.")
    return int(usuario["id_sucursal"])

def _verificar_acceso_pedido(db: Session, pedido_id: int, usuario: dict):
    """CLIENTE: solo sus pedidos. VENDEDOR/PASTELERA: solo los de su sucursal. El resto: todos."""
    pedido = ventas_service.obtener_pedido(db=db, pedido_id=pedido_id)
    if usuario["rol"] == "CLIENTE" and str(pedido.cliente_id) != str(usuario["id"]):
        raise HTTPException(status_code=403, detail="No tienes acceso a este pedido")
    sucursal = _sucursal_del_usuario(usuario)
    if sucursal is not None and pedido.id_sucursal != sucursal:
        raise HTTPException(status_code=403, detail="Este pedido es de otra sucursal")
    return pedido

@router.get("/reglas-pedido-web")
def reglas_pedido_web():
    """Pública. Fechas válidas para un pedido web: anticipación mínima y máxima, primera y última fecha (hora de Colombia)."""
    return ventas_service.reglas_pedido_web()

# ======================================================== creación y pagos
@router.post("/pedidos", response_model=PedidoResponse)
def crear_nuevo_pedido(
    pedido: PedidoCreate,
    cliente_id: Optional[str] = None,
    vendedor_id: Optional[str] = None,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "VENDEDOR", "CLIENTE"]))
):
    """
    Crea un pedido. Precio y nombre salen del catálogo. Si es E-Commerce o pago por transferencia/QR,
    queda pendiente de pago y devuelve la URL del QR. Un CLIENTE solo puede crear pedidos a su nombre;
    el personal indica cliente_id (en el POS es opcional: sin él es venta a consumidor final). Un VENDEDOR solo vende en su sucursal. Con `facturar_a` la factura
    se emite a nombre de ese adquiriente.
    """
    if usuario["rol"] == "CLIENTE":
        cliente_id = usuario["id"]
        vendedor_id = None
    else:
        # Sin cliente = venta a consumidor final (solo en mostrador): sin puntos, correo ni WhatsApp,
        # y la factura sale a nombre de "Consumidor Final".
        if not cliente_id and pedido.origen != "POS":
            raise HTTPException(status_code=400, detail="cliente_id es obligatorio")
        vendedor_id = vendedor_id or usuario["id"]
        sucursal = _sucursal_del_usuario(usuario)
        if sucursal is not None:
            if pedido.id_sucursal is not None and pedido.id_sucursal != sucursal:
                raise HTTPException(status_code=403, detail="Solo puedes vender en tu sucursal")
            pedido.id_sucursal = sucursal
        if pedido.origen == "POS":
            caja_service.exigir_turno_abierto(db, usuario)
    return ventas_service.crear_pedido(db=db, pedido=pedido, cliente_id=cliente_id, vendedor_id=vendedor_id)

@router.post("/pedidos/{pedido_id}/confirmar-pago", response_model=PedidoResponse)
def confirmar_pago_pedido(
    pedido_id: int,
    confirmacion: ConfirmacionPago,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "VENDEDOR"]))
):
    """
    Registra un pago (abono o pago de un QR/pasarela). Con `pago_id` de la pasarela, confirmar dos veces
    el mismo pago no lo duplica. No permite pagar más que el saldo pendiente.
    """
    pedido = _verificar_acceso_pedido(db, pedido_id, usuario)
    if pedido.origen == "POS":
        caja_service.exigir_turno_abierto(db, usuario)
    if confirmacion.metodo_pago in ventas_service.METODOS_DIFERIDOS and not confirmacion.pago_id:
        # Abono por transferencia: no se registra todavía, se solicita a Factus Pay y queda pendiente
        return ventas_service.solicitar_pago_en_linea(db, pedido_id, confirmacion.monto)
    return ventas_service.confirmar_y_descontar_pago(db=db, pedido_id=pedido_id, confirmacion=confirmacion, usuario_id=usuario["id"])

@router.post("/pedidos/{pedido_id}/pago-pendiente/cancelar", response_model=PedidoResponse)
def cancelar_pago_pendiente(
    pedido_id: int,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "VENDEDOR"]))
):
    """Quita una transferencia solicitada que no se va a pagar (el cliente prefiere otro medio)."""
    _verificar_acceso_pedido(db, pedido_id, usuario)
    return ventas_service.cancelar_pago_pendiente(db, pedido_id)

@router.post("/pedidos/{pedido_id}/simular-pago", response_model=PedidoResponse)
def simular_pago(
    pedido_id: int,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CLIENTE", "CEO", "GERENTE", "VENDEDOR"]))
):
    """
    SOLO PRUEBAS (PAGO_SIMULADO_ACTIVO=true), mientras no esté conectado Factus Pay: hace de cuenta que la
    pasarela confirmó el pago pendiente de un pedido (web o transferencia en el POS). El cliente solo puede
    simular sus pedidos web; el personal, los de su sucursal. En producción el flag está apagado y responde 404.
    """
    pedido = _verificar_acceso_pedido(db, pedido_id, usuario)
    if integ.wompi_activo():
        # Con Wompi conectado no se simula nada: se pregunta a la pasarela si el pago ya llegó
        return ventas_service.verificar_pago_en_linea(db, pedido_id, usuario["id"])
    if not settings.PAGO_SIMULADO_ACTIVO:
        raise HTTPException(status_code=404, detail="Not Found")
    if usuario["rol"] == "CLIENTE" and pedido.origen != "ECOMMERCE":
        raise HTTPException(status_code=400, detail="Solo se puede simular el pago de un pedido web")
    if pedido.saldo_pendiente <= 0:
        return pedido  # Ya estaba pagado: idempotente
    if not pedido.pago_pendiente_monto and pedido.estado_pago != "PENDIENTE_PAGO_QR":
        raise HTTPException(status_code=400, detail="Este pedido no tiene un pago en línea pendiente")
    if pedido.origen == "POS":
        caja_service.exigir_turno_abierto(db, usuario)
    # Monto del cobro pendiente: el que se mandó a la pasarela (puede ser un abono), no necesariamente todo el saldo
    monto = min(pedido.pago_pendiente_monto or pedido.saldo_pendiente, pedido.saldo_pendiente)
    confirmacion = ConfirmacionPago(
        pago_id=f"SIMULADO_{pedido_id}_{len(pedido.pagos)}",  # idempotente: reintentar no duplica el pago
        monto=monto,
        metodo_pago="PSE" if pedido.origen == "ECOMMERCE" else "TRANSFERENCIA",
    )
    return ventas_service.confirmar_y_descontar_pago(db=db, pedido_id=pedido_id, confirmacion=confirmacion, usuario_id=usuario["id"])

@router.post("/pedidos/{pedido_id}/entregar", response_model=PedidoResponse)
def entregar_pedido(
    pedido_id: int,
    metodo_pago_final: str = "EFECTIVO",
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "VENDEDOR"]))
):
    """Marca el pedido como entregado. Si había saldo, lo cobra. Dispara la encuesta por WhatsApp."""
    pedido = _verificar_acceso_pedido(db, pedido_id, usuario)
    if pedido.origen == "POS" and pedido.saldo_pendiente > 0:
        caja_service.exigir_turno_abierto(db, usuario)  # Solo si va a cobrar un saldo
    return ventas_service.entregar_pedido_y_saldar(db=db, pedido_id=pedido_id, metodo_pago_final=metodo_pago_final, usuario_id=usuario["id"])

@router.put("/pedidos/{pedido_id}/entrega", response_model=PedidoResponse)
def modificar_entrega(
    pedido_id: int,
    datos: EntregaUpdate,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "VENDEDOR", "CLIENTE"]))
):
    """Cambiar fecha, tipo de entrega, dirección o notas. El cliente puede mientras la cocina no haya empezado,
    y la nueva fecha debe cumplir las mismas reglas que al comprar (anticipación y horario de la sucursal)."""
    _verificar_acceso_pedido(db, pedido_id, usuario)
    return ventas_service.modificar_entrega(db, pedido_id, datos, usuario)

@router.post("/pedidos/{pedido_id}/cancelar", response_model=PedidoResponse)
def cancelar_pedido(
    pedido_id: int,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CLIENTE"]))
):
    """El cliente cancela su pedido si todavía no ha pagado nada. Si ya pagó, debe comunicarse con la tienda."""
    _verificar_acceso_pedido(db, pedido_id, usuario)
    return ventas_service.cancelar_por_cliente(db, pedido_id, usuario["id"])

@router.post("/pedidos/{pedido_id}/anular", response_model=PedidoResponse)
def anular_pedido(
    pedido_id: int,
    datos: AnulacionPedido,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ADMIN))
):
    """
    Anula un pedido no entregado: devuelve el inventario, reversa el ingreso en finanzas y los puntos.
    Si ya estaba facturado, emite primero la nota crédito ante la DIAN.
    """
    return ventas_service.anular_pedido(db=db, pedido_id=pedido_id, motivo=datos.motivo, usuario_id=usuario["id"])

# ======================================================== preparación / cocina
@router.put("/pedidos/{pedido_id}/preparacion", response_model=PedidoResponse)
def cambiar_preparacion(
    pedido_id: int,
    datos: CambioEstado,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_COCINA))
):
    """EN_ESPERA -> EN_PREPARACION -> LISTO. Al marcar LISTO se avisa al cliente por WhatsApp."""
    _verificar_acceso_pedido(db, pedido_id, usuario)
    return ventas_service.cambiar_estado_preparacion(db=db, pedido_id=pedido_id, estado=datos.estado, usuario_id=usuario["id"])

@router.get("/cocina", response_model=List[PedidoResponse])
def cola_de_cocina(
    id_sucursal: Optional[int] = None,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_COCINA))
):
    """Pedidos pagados que falta preparar, los de entrega más próxima primero. Cada sucursal ve la suya."""
    sucursal = _sucursal_del_usuario(usuario)
    if sucursal is not None:
        id_sucursal = sucursal
    return ventas_service.cola_de_cocina(db, id_sucursal)

@router.get("/cocina/tablero", response_model=TableroCocina)
def tablero_cocina(
    id_sucursal: Optional[int] = None,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_COCINA))
):
    """Cocina agrupada por entrega: atrasados, hoy, mañana, próximos y sin fecha (ventas de mostrador)."""
    sucursal = _sucursal_del_usuario(usuario)
    if sucursal is not None:
        id_sucursal = sucursal
    return ventas_service.tablero_cocina(db, id_sucursal)

# ============================================================== consultas
@router.get("/pedidos", response_model=PedidoListado)
def listar_pedidos(
    estado_pago: Optional[str] = None,
    origen: Optional[str] = None,
    estado_preparacion: Optional[str] = None,
    estado_logistico: Optional[str] = None,
    cliente_id: Optional[str] = None,
    id_sucursal: Optional[int] = None,
    factura_estado: Optional[str] = None,
    desde: Optional[datetime] = None,
    hasta: Optional[datetime] = None,
    incluir_anulados: bool = True,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_PERSONAL))
):
    """Lista paginada de pedidos con filtros. Devuelve { total, skip, limit, items }. Un VENDEDOR ve solo su sucursal."""
    sucursal = _sucursal_del_usuario(usuario)
    if sucursal is not None:
        if id_sucursal is not None and id_sucursal != sucursal:
            raise HTTPException(status_code=403, detail="Solo puedes consultar los pedidos de tu sucursal")
        id_sucursal = sucursal
    return ventas_service.listar_pedidos(
        db, estado_pago, origen, estado_preparacion, estado_logistico, cliente_id, id_sucursal,
        factura_estado, desde, hasta, incluir_anulados, skip, limit,
    )

@router.get("/mis-pedidos", response_model=PedidoListado)
def mis_pedidos(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CLIENTE"]))
):
    """Pedidos del cliente autenticado."""
    return ventas_service.listar_pedidos(db, cliente_id=usuario["id"], skip=skip, limit=limit)

@router.get("/pedidos/{pedido_id}", response_model=PedidoDetalleCompleto)
def obtener_pedido(
    pedido_id: int,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_TODOS))
):
    """Pedido completo con detalles, pagos e historial de estados."""
    return _verificar_acceso_pedido(db, pedido_id, usuario)

@router.get("/pedidos/{pedido_id}/historial", response_model=List[HistorialEstadoResponse])
def historial_estados(
    pedido_id: int,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_PERSONAL))
):
    _verificar_acceso_pedido(db, pedido_id, usuario)
    return ventas_service.historial_de_estados(db, pedido_id)

# ============================================================== facturación
@router.get("/pedidos/{pedido_id}/factura/detalle")
def detalle_factura(
    pedido_id: int,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_TODOS))
):
    """CUFE, número, QR, URL pública, error (si falló), respuesta de Factus y nota crédito si el pedido se anuló."""
    _verificar_acceso_pedido(db, pedido_id, usuario)
    return ventas_service.obtener_detalle_factura(db=db, pedido_id=pedido_id)

@router.post("/pedidos/{pedido_id}/factura/reintentar")
def reintentar_factura(
    pedido_id: int,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "CONTADOR"]))
):
    """Reintenta emitir la factura de un pedido pagado que quedó sin factura."""
    return ventas_service.reintentar_factura(db=db, pedido_id=pedido_id)

@router.get("/pedidos/{pedido_id}/factura")
def descargar_factura(
    pedido_id: int,
    formato: str = "pdf",
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_TODOS))
):
    """PDF o XML de la factura electrónica desde Factus, en Base64."""
    _verificar_acceso_pedido(db, pedido_id, usuario)
    return ventas_service.obtener_factura_dian(db=db, pedido_id=pedido_id, formato=formato)

# ================================================================ reportes
@router.get("/reportes/resumen")
def reporte_resumen(
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None, id_sucursal: Optional[int] = None,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "CONTADOR"]))
):
    """Vendido, cobrado, por cobrar, ticket promedio y desglose por origen y medio de pago."""
    return reportes_service.resumen_ventas(db, desde, hasta, id_sucursal)

@router.get("/reportes/top-productos")
def reporte_top_productos(
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None, id_sucursal: Optional[int] = None, limite: int = 10,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "CONTADOR"]))
):
    return reportes_service.top_productos(db, desde, hasta, id_sucursal, limite)

@router.get("/reportes/por-dia")
def reporte_por_dia(
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None, id_sucursal: Optional[int] = None,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "CONTADOR"]))
):
    return reportes_service.ventas_por_dia(db, desde, hasta, id_sucursal)

# ====================================================== panel y producción
@router.get("/panel")
def panel(
    id_sucursal: Optional[int] = None,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(ROLES_COCINA + ["CONTADOR"]))
):
    """Contadores del tablero: transferencias por confirmar, por preparar, para hoy, atrasados, facturas con error…
    Cada sucursal ve la suya."""
    sucursal = _sucursal_del_usuario(usuario)
    return ventas_service.panel(db, sucursal if sucursal is not None else id_sucursal)

@router.get("/produccion/plan")
def plan_de_produccion(
    desde: Optional[date] = None,
    hasta: Optional[date] = None,
    id_sucursal: Optional[int] = None,
    db: Session = Depends(get_db),
    usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "PASTELERA"]))
):
    """Qué hay que preparar cada día (por sucursal) y cuántos insumos consume, según las recetas.
    Por defecto, los próximos 7 días. Máximo 31 días."""
    sucursal = _sucursal_del_usuario(usuario)
    if sucursal is not None:
        if id_sucursal is not None and id_sucursal != sucursal:
            raise HTTPException(status_code=403, detail="Solo puedes ver el plan de tu sucursal")
        id_sucursal = sucursal
    return produccion_service.plan_de_produccion(db, desde, hasta, id_sucursal)

# ============================================================ caja del POS
@router.post("/caja/abrir", response_model=TurnoCajaResponse)
def abrir_caja(datos: AbrirCaja, db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "VENDEDOR"]))):
    """Abre el turno de caja con la base de efectivo. Un VENDEDOR abre en su sucursal."""
    return caja_service.abrir_turno(db, usuario, datos.base_inicial, datos.id_sucursal, datos.notas)

@router.get("/caja/actual")
def caja_actual(db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "VENDEDOR"]))):
    """Tu turno abierto con lo vendido hasta ahora y el efectivo que debería haber."""
    turno = caja_service.turno_abierto(db, usuario["id"])
    if not turno:
        raise HTTPException(status_code=404, detail="No tienes una caja abierta")
    return caja_service.resumen_turno(db, turno)

@router.post("/caja/cerrar")
def cerrar_caja(datos: CerrarCaja, db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "VENDEDOR"]))):
    """Cierra tu turno: compara el efectivo contado con el esperado (base + pagos en efectivo) y guarda la diferencia."""
    return caja_service.cerrar_turno(db, usuario, datos.efectivo_contado, datos.notas)

@router.get("/caja/turnos", response_model=List[TurnoCajaResponse])
def listar_turnos(
    id_sucursal: Optional[int] = None, usuario_id: Optional[str] = None, estado: Optional[str] = None,
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None, skip: int = 0, limit: int = 50,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "CONTADOR", "VENDEDOR"]))
):
    """Historial de turnos. Un VENDEDOR solo ve los suyos."""
    if usuario["rol"] == "VENDEDOR":
        usuario_id, id_sucursal = usuario["id"], None
    return caja_service.listar_turnos(db, id_sucursal, usuario_id, estado, desde, hasta, skip, limit)

@router.get("/caja/turnos/{turno_id}")
def detalle_turno(turno_id: int, db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO", "GERENTE", "CONTADOR", "VENDEDOR"]))):
    """Detalle de un turno con ventas por medio de pago. Un VENDEDOR solo ve los suyos."""
    turno = caja_service.obtener_turno(db, turno_id)
    if usuario["rol"] == "VENDEDOR" and turno.usuario_id != str(usuario["id"]):
        raise HTTPException(status_code=403, detail="Este turno es de otra persona")
    return caja_service.resumen_turno(db, turno)

# ======================================================== sincronización
@router.get("/sincronizacion/estado")
def estado_sincronizacion(db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(ADMIN))):
    """Cuántos pedidos tienen trabajo pendiente con inventario, finanzas, clientes o Factus."""
    return {"pedidos_pendientes": sincronizacion.contar_pendientes(db)}

@router.post("/sincronizacion/ejecutar")
def ejecutar_sincronizacion(usuario: dict = Depends(requerir_rol(ADMIN))):
    """Fuerza ahora el reintento de lo pendiente, la expiración de pedidos sin pago y los recordatorios
    (todo esto también corre solo cada minuto)."""
    return {**sincronizacion.sincronizar_pendientes(), **sincronizacion.ejecutar_tareas_periodicas()}

# ======================================================== uso interno (entre servicios)
class ConsultaCompra(BaseModel):
    cliente_id: str
    presentacion_ids: List[int] = Field(..., min_length=1, max_length=200)

@router.post("/internal/compra-verificada", include_in_schema=False)
def compra_verificada(datos: ConsultaCompra, db: Session = Depends(get_db), _=Depends(requerir_clave_interna)):
    """¿El cliente recibió (pedido ENTREGADO y no anulado) alguna de estas presentaciones?
    La usa catalogo_web para permitir reseñas solo de productos comprados. El gateway no expone /internal."""
    existe = (
        db.query(DetallePedido.id)
        .join(Pedido, Pedido.id == DetallePedido.pedido_id)
        .filter(
            Pedido.cliente_id == datos.cliente_id,
            Pedido.anulado.isnot(True),
            Pedido.estado_logistico == "ENTREGADO",
            DetallePedido.presentacion_id.in_(datos.presentacion_ids),
        )
        .first()
    )
    return {"compro": existe is not None}
