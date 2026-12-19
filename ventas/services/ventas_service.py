import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from core.config import settings
from models.ventas import Pedido, DetallePedido, HistorialPago, HistorialEstado
from schemas.ventas import PedidoCreate, ConfirmacionPago, EntregaUpdate, METODOS_PAGO
from services import integraciones as integ
from services import caja_service
from services.sincronizacion import facturar, sincronizar_pedido

logger = logging.getLogger("ventas")

# Pagos que se hacen por QR/pasarela y se confirman después (el resto se cobra en el momento)
# Medios que se confirman después, cuando la pasarela (Factus Pay) avisa que llegó el pago. Mientras tanto el
# pedido queda PENDIENTE_PAGO_QR hasta que Factus Pay confirma el recaudo.
METODOS_DIFERIDOS = {"TRANSFERENCIA"}
TOLERANCIA = 0.005

def _r(valor: float) -> float:
    return round(float(valor), 2)

BOGOTA = timezone(timedelta(hours=-5))  # Colombia no tiene horario de verano

def _a_utc_naive(fecha: Optional[datetime]) -> Optional[datetime]:
    """Las fechas se guardan en UTC sin zona. Con zona horaria se convierte; sin ella se asume hora de Colombia."""
    if fecha is None:
        return None
    if fecha.tzinfo is None:
        fecha = fecha.replace(tzinfo=BOGOTA)
    return fecha.astimezone(timezone.utc).replace(tzinfo=None)

def reglas_pedido_web() -> dict:
    """Fechas válidas para un pedido web (en hora de Colombia). La tienda las usa para armar el calendario."""
    hoy = datetime.now(BOGOTA).date()
    return {
        "anticipacion_minima_dias": settings.ANTICIPACION_MINIMA_DIAS_ECOMMERCE,
        "anticipacion_maxima_dias": settings.ANTICIPACION_MAXIMA_DIAS_ECOMMERCE,
        "primera_fecha_disponible": (hoy + timedelta(days=settings.ANTICIPACION_MINIMA_DIAS_ECOMMERCE)).isoformat(),
        "ultima_fecha_disponible": (hoy + timedelta(days=settings.ANTICIPACION_MAXIMA_DIAS_ECOMMERCE)).isoformat(),
    }

def _validar_fecha_web(sucursal: dict, fecha_utc_naive: datetime):
    """Anticipación mínima y máxima, y que la sucursal atienda ese día y a esa hora (hora de Colombia)."""
    reglas = reglas_pedido_web()
    local = fecha_utc_naive.replace(tzinfo=timezone.utc).astimezone(BOGOTA)
    fecha_local = local.date()
    if fecha_local.isoformat() < reglas["primera_fecha_disponible"]:
        raise HTTPException(status_code=400, detail=(
            f"Los pedidos web se hacen con mínimo {reglas['anticipacion_minima_dias']} días de anticipación. "
            f"La primera fecha disponible es el {reglas['primera_fecha_disponible']}."))
    if fecha_local.isoformat() > reglas["ultima_fecha_disponible"]:
        raise HTTPException(status_code=400, detail=f"Solo se reciben pedidos hasta el {reglas['ultima_fecha_disponible']}.")

    nombre = sucursal.get("nombre", "La sucursal")
    dias = {int(d) for d in (sucursal.get("dias_atencion") or "0,1,2,3,4,5,6").split(",") if d != ""}
    if local.weekday() not in dias:
        raise HTTPException(status_code=400, detail=f"{nombre} no atiende ese día de la semana. Elige otra fecha.")
    apertura = sucursal.get("hora_apertura") or "00:00"
    cierre = sucursal.get("hora_cierre") or "23:59"
    if not (apertura <= local.strftime("%H:%M") <= cierre):
        raise HTTPException(status_code=400, detail=f"{nombre} atiende de {apertura} a {cierre}. Elige una hora dentro de ese horario.")
    cerradas = integ.fechas_cerradas(sucursal["id"], fecha_local)
    if cerradas:
        raise HTTPException(status_code=400, detail=f"{nombre} está cerrada ese día ({cerradas[0].get('motivo')}). Elige otra fecha.")

def _validar_reglas_pedido_web(pedido: PedidoCreate, fecha_utc_naive: Optional[datetime]):
    """Los pedidos web son por encargo: sucursal de recogida, y fecha con anticipación mínima dentro del calendario."""
    if pedido.id_sucursal is None:
        raise HTTPException(status_code=400, detail="Elige la sucursal que prepara tu pedido (id_sucursal)")
    sucursal = integ.obtener_sucursal_publica(pedido.id_sucursal)
    if sucursal is None:
        raise HTTPException(status_code=400, detail="Esa sucursal no existe o está cerrada")
    if fecha_utc_naive is None:
        raise HTTPException(status_code=400, detail="Elige la fecha en que quieres tu pedido (fecha_entrega_programada)")
    _validar_fecha_web(sucursal, fecha_utc_naive)

# =============================================================== utilidades
def _registrar_estado(db: Session, pedido: Pedido, campo: str, nuevo: str, usuario_id: Optional[str]):
    anterior = getattr(pedido, campo)
    if anterior == nuevo:
        return
    setattr(pedido, campo, nuevo)
    db.add(HistorialEstado(pedido_id=pedido.id, campo=campo, valor_anterior=anterior, valor_nuevo=nuevo, usuario_id=usuario_id))

def obtener_pedido(db: Session, pedido_id: int, bloquear: bool = False) -> Pedido:
    query = db.query(Pedido).filter(Pedido.id == pedido_id)
    if bloquear:
        query = query.with_for_update()  # Evita que dos pagos simultáneos pisen el saldo
    pedido = query.first()
    if not pedido:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    return pedido

def _exigir_no_anulado(pedido: Pedido):
    if pedido.anulado:
        raise HTTPException(status_code=400, detail="El pedido está anulado")

# ======================================================== creación de pedidos
def crear_pedido(db: Session, pedido: PedidoCreate, cliente_id: str, vendedor_id: Optional[str]):
    if pedido.origen == "POS" and pedido.id_sucursal is None:
        raise HTTPException(status_code=400, detail="Los pedidos de POS deben indicar id_sucursal")
    if pedido.tipo_entrega == "DOMICILIO" and not pedido.direccion_entrega:
        raise HTTPException(status_code=400, detail="Un pedido a domicilio necesita direccion_entrega")
    if pedido.venta_vitrina:
        if pedido.origen != "POS":
            raise HTTPException(status_code=400, detail="Solo el punto de venta vende de la vitrina")
        if pedido.fecha_entrega_programada or pedido.tipo_entrega != "RECOGER":
            raise HTTPException(status_code=400, detail="Una venta de vitrina se entrega en el momento: no lleva fecha ni domicilio")
    if pedido.origen == "ECOMMERCE" and pedido.tipo_entrega == "DOMICILIO" and not integ.domicilio_habilitado():
        raise HTTPException(status_code=400, detail="Por ahora no hacemos entregas a domicilio. Elige recoger en tienda.")
    fecha_programada = _a_utc_naive(pedido.fecha_entrega_programada)
    if fecha_programada and fecha_programada < datetime.utcnow() - timedelta(minutes=5):
        raise HTTPException(status_code=400, detail="La fecha de entrega programada ya pasó")
    if pedido.origen == "ECOMMERCE":
        _validar_reglas_pedido_web(pedido, fecha_programada)

    # Nombre y precio salen del catálogo ANTES de guardar nada.
    # Todo es por encargo: no se bloquea por "unidades", solo por producto inactivo.
    catalogo = {}
    for item in pedido.detalles:
        if item.presentacion_id not in catalogo:
            info = integ.info_catalogo(item.presentacion_id)
            if not info.get("activo", True):
                raise HTTPException(status_code=400, detail=f"'{info.get('nombre_completo')}' no está disponible")
            catalogo[item.presentacion_id] = info
    total = _r(sum(item.cantidad * float(catalogo[item.presentacion_id]["precio"]) for item in pedido.detalles))

    if pedido.pago_inicial and pedido.pago_inicial.monto > total + TOLERANCIA:
        raise HTTPException(status_code=400, detail=f"El pago ({pedido.pago_inicial.monto}) supera el total del pedido ({total})")
    if pedido.origen == "ECOMMERCE" and (not pedido.pago_inicial or pedido.pago_inicial.monto < total - TOLERANCIA):
        raise HTTPException(status_code=400, detail="En compras web debes pagar el 100% del pedido.")
    if pedido.venta_vitrina:
        # El producto sale en el momento: se cobra completo y con un medio que se confirma ahí mismo
        if not pedido.pago_inicial or pedido.pago_inicial.monto < total - TOLERANCIA:
            raise HTTPException(status_code=400, detail="Una venta de vitrina se paga completa (sin abonos).")
    # Si el primer pago no cubre el total, es un abono: debe ser al menos la mitad.
    if pedido.pago_inicial and pedido.pago_inicial.monto < total - TOLERANCIA:
        minimo = _r(total * settings.ABONO_MINIMO_FRACCION)
        if pedido.pago_inicial.monto < minimo - TOLERANCIA:
            raise HTTPException(status_code=400, detail=f"El abono mínimo es la mitad del pedido ({minimo}).")

    # Pedir factura a nombre de alguien implica pedir factura
    quiere_factura = pedido.requiere_factura or pedido.facturar_a is not None
    facturar_a = pedido.facturar_a.model_dump() if pedido.facturar_a else None
    if quiere_factura and not facturar_a and cliente_id:
        # Si el cliente tiene su documento registrado, la factura sale a su nombre (si no, a consumidor final).
        # Se guarda una copia en el pedido para que la factura no cambie si después editan al cliente.
        contacto = integ.obtener_contacto_cliente(cliente_id)
        if contacto.get("numero_documento"):
            facturar_a = {
                "tipo_documento": contacto.get("tipo_documento") or "CC",
                "numero_documento": contacto["numero_documento"],
                "nombre": contacto.get("nombre") or "Cliente",
                "email": contacto.get("email"),
                "telefono": contacto.get("telefono"),
            }
    db_pedido = Pedido(
        cliente_id=cliente_id,
        vendedor_id=vendedor_id,
        origen=pedido.origen,
        id_sucursal=pedido.id_sucursal,
        total_a_pagar=total,
        total_abonado=0.0,
        saldo_pendiente=total,
        estado_pago="PENDIENTE",
        tipo_entrega=pedido.tipo_entrega,
        direccion_entrega=pedido.direccion_entrega,
        fecha_entrega_programada=fecha_programada,
        notas=pedido.notas,
        facturar_a=json.dumps(facturar_a, ensure_ascii=False) if facturar_a else None,
        requiere_factura=quiere_factura,
        factura_estado="SIN_FACTURA" if quiere_factura else "NO_SOLICITADA",
    )
    db.add(db_pedido)
    db.flush()
    for item in pedido.detalles:
        info = catalogo[item.presentacion_id]
        precio = float(info["precio"])
        db.add(DetallePedido(
            pedido_id=db_pedido.id, presentacion_id=item.presentacion_id, nombre_producto=info["nombre_completo"],
            cantidad=item.cantidad, precio_unitario=precio, subtotal=_r(item.cantidad * precio),
            iva_porcentaje=float(info.get("iva_porcentaje") or 0.0),
        ))

    if pedido.venta_vitrina:
        # Sale de vitrina: no va a cocina y los insumos se descontaron cuando se produjo. Con pago inmediato se
        # entrega ya; con transferencia las unidades quedan apartadas y se entrega cuando llegue el pago.
        db_pedido.venta_vitrina = True
        db_pedido.inventario_descontado = True
        _registrar_estado(db, db_pedido, "estado_preparacion", "LISTO", vendedor_id)
        if pedido.pago_inicial.metodo_pago not in METODOS_DIFERIDOS:
            _registrar_estado(db, db_pedido, "estado_logistico", "ENTREGADO", vendedor_id)
        try:
            integ.descontar_vitrina(
                db_pedido.id, pedido.id_sucursal,
                [{"presentacion_id": d.presentacion_id, "cantidad": d.cantidad} for d in pedido.detalles],
            )
        except HTTPException:
            db.rollback()  # No hay unidades suficientes: la venta no se crea
            raise
        try:
            db.commit()
        except Exception:
            db.rollback()
            integ.devolver_vitrina(db_pedido.id)  # Compensación: las unidades vuelven a vitrina
            raise
    else:
        db.commit()
    db.refresh(db_pedido)

    if pedido.pago_inicial:
        metodo = pedido.pago_inicial.metodo_pago
        if pedido.origen == "ECOMMERCE" or metodo in METODOS_DIFERIDOS:
            # Pago por QR/pasarela: se confirma después con /confirmar-pago
            _solicitar(db_pedido, pedido.pago_inicial.monto)
            _registrar_estado(db, db_pedido, "estado_pago", "PENDIENTE_PAGO_QR", vendedor_id)
            db.commit()
        else:
            _procesar_pago(db, db_pedido, pedido.pago_inicial.monto, metodo, usuario_id=vendedor_id)

    db.refresh(db_pedido)
    return db_pedido

# ================================================================== pagos
def _procesar_pago(db: Session, pedido: Pedido, monto: float, metodo: str, url_comprobante: Optional[str] = None,
                   referencia_externa: Optional[str] = None, usuario_id: Optional[str] = None,
                   avisar: bool = True) -> HistorialPago:
    """Registra un pago aprobado y completa lo que depende de él (inventario, finanzas, factura, puntos)."""
    _exigir_no_anulado(pedido)
    monto = _r(monto)
    if monto > pedido.saldo_pendiente + TOLERANCIA:
        raise HTTPException(status_code=400, detail=f"El pago ({monto}) supera el saldo pendiente ({_r(pedido.saldo_pendiente)})")

    # Una venta de mostrador queda ligada al turno de caja abierto de quien cobra
    turno = caja_service.turno_abierto(db, usuario_id) if (usuario_id and pedido.origen == "POS") else None
    pago = HistorialPago(
        pedido_id=pedido.id, monto=monto, metodo_pago=metodo, estado="APROBADO",
        url_comprobante=url_comprobante, referencia_externa=referencia_externa,
        usuario_id=str(usuario_id) if usuario_id else None, turno_id=turno.id if turno else None,
    )
    db.add(pago)
    pedido.total_abonado = _r(pedido.total_abonado + monto)
    pedido.saldo_pendiente = max(_r(pedido.total_a_pagar - pedido.total_abonado), 0.0)
    _registrar_estado(db, pedido, "estado_pago", "PAGADO_TOTAL" if pedido.saldo_pendiente <= TOLERANCIA else "ABONADO", usuario_id)
    if metodo in METODOS_DIFERIDOS:
        pedido.pago_pendiente_monto = None  # llegó el pago en línea que se estaba esperando
        pedido.pasarela_referencia = None
    if pedido.venta_vitrina and pedido.estado_pago == "PAGADO_TOTAL" and pedido.estado_logistico != "ENTREGADO":
        _registrar_estado(db, pedido, "estado_logistico", "ENTREGADO", usuario_id)  # vitrina apartada: ya se lleva
    db.commit()  # El pago queda guardado antes de llamar a servicios externos
    db.refresh(pago)

    # Si algo falla aquí, el pedido queda marcado como pendiente y sincronizacion.py lo completa
    try:
        sincronizar_pedido(db, pedido)
    except Exception as e:
        db.rollback()
        logger.exception("Pedido %s: no se pudo completar la sincronización inmediata: %s", pedido.id, e)
    # Se le confirma por WhatsApp que su pago llegó (tienda o POS; sin teléfono no sale nada).
    # Al cobrar el saldo en la entrega no se avisa: ahí ya le llega el mensaje de pedido entregado.
    if settings.AVISO_PAGO_ACTIVO and avisar:
        avisar_cliente(pedido, "PAGO_CONFIRMADO", monto_pagado=monto)
    return pago

def _url_pago(pedido_id: int, monto: float) -> str:
    """Sin Factus Pay configurado no hay recaudo real: el QR solo muestra este enlace de referencia."""
    return f"https://pay-api-sandbox.factus.com.co/simulator?ref=PEDIDO_{pedido_id}&amount={_r(monto)}"

def _solicitar(pedido: Pedido, monto: float):
    """Deja pendiente un cobro en línea. Con Factus Pay crea el recaudo y guarda su QR; si Factus Pay no responde,
    el cobro queda pendiente igual y el ciclo de sincronización vuelve a intentarlo. Sin Factus Pay: enlace de prueba."""
    pedido.pago_pendiente_monto = _r(monto)
    pedido.pasarela_referencia = None
    pedido.qr_pago_url = None
    if integ.factus_pay_activo():
        if _r(monto) < integ.MONTO_MINIMO_FACTUS_PAY:
            raise HTTPException(status_code=400, detail=f"Factus Pay solo cobra desde ${integ.MONTO_MINIMO_FACTUS_PAY:,}".replace(",", ".")
                                + ". Un valor menor se paga en efectivo en la tienda.")
        cobro = integ.crear_cobro_factus_pay(pedido, monto)
        if cobro:
            pedido.pasarela_referencia = cobro["referencia"]
            pedido.qr_pago_url = cobro["qr"]
    else:
        pedido.qr_pago_url = _url_pago(pedido.id, monto)

def verificar_pago_en_linea(db: Session, pedido_id: int, usuario_id: Optional[str] = None) -> Pedido:
    """Pregunta a Factus Pay por el cobro pendiente del pedido. Pagado: registra el pago (y factura si cubre todo).
    Fallido o con el QR vencido: genera un QR nuevo. Si no se pudo crear antes, lo intenta otra vez."""
    pedido = obtener_pedido(db, pedido_id)
    if pedido.anulado or not pedido.pago_pendiente_monto or not integ.factus_pay_activo():
        return pedido
    if not pedido.pasarela_referencia:
        _solicitar(pedido, pedido.pago_pendiente_monto)  # el intento anterior falló o el QR se renovó
        db.commit()
        db.refresh(pedido)
        return pedido
    t = integ.consultar_cobro_factus_pay(pedido.pasarela_referencia)
    if not t:
        return pedido
    if t["status"] == "paid":
        confirmacion = ConfirmacionPago(
            pago_id=f"FACTUSPAY_{t['referencia']}",  # idempotente: si se consulta dos veces no se duplica
            monto=min(t["amount"] or pedido.pago_pendiente_monto, pedido.saldo_pendiente),
            metodo_pago="TRANSFERENCIA",  # Factus Pay (Bre-B) es una transferencia, venga de la tienda o del POS
        )
        logger.info("Pedido %s: Factus Pay recibió el pago %s", pedido.id, t["referencia"])
        return confirmar_y_descontar_pago(db, pedido.id, confirmacion, usuario_id)
    vencido = t["expira"] is not None and t["expira"] <= datetime.now(timezone.utc)
    if t["status"] in ("failed", "no_existe") or (t["status"] == "ready" and vencido):
        logger.info("Pedido %s: el cobro %s quedó %s. Se genera un QR nuevo.", pedido.id, t["referencia"],
                    "vencido" if vencido else t["status"])
        _solicitar(pedido, pedido.pago_pendiente_monto)
        db.commit()
    elif t["qr"] and pedido.qr_pago_url != t["qr"]:
        pedido.qr_pago_url = t["qr"]
        db.commit()
    db.refresh(pedido)
    return pedido

def confirmar_pago_por_webhook(db: Session, referencia: str) -> Optional[Pedido]:
    """Factus Pay avisó que un recaudo quedó pagado. No se confía en el aviso: se vuelve a consultar el recaudo."""
    pedido = db.query(Pedido).filter(Pedido.pasarela_referencia == referencia).first()
    if not pedido:
        logger.info("Webhook de Factus Pay para un recaudo que no está pendiente: %s", referencia)
        return None
    return verificar_pago_en_linea(db, pedido.id)

def solicitar_pago_en_linea(db: Session, pedido_id: int, monto: float) -> Pedido:
    """Abono o saldo por transferencia: queda pendiente hasta que Factus Pay confirme el pago.
    El estado del pedido no cambia (si ya estaba abonado sigue en cocina)."""
    pedido = obtener_pedido(db, pedido_id, bloquear=True)
    _exigir_no_anulado(pedido)
    if pedido.estado_logistico == "ENTREGADO" or pedido.saldo_pendiente <= TOLERANCIA:
        raise HTTPException(status_code=400, detail="Este pedido no tiene saldo por pagar")
    if pedido.pago_pendiente_monto:
        raise HTTPException(status_code=409, detail=f"Ya hay una transferencia pendiente de {_r(pedido.pago_pendiente_monto)}. "
                                                     "Espera a que llegue el pago o cancélala.")
    monto = _r(monto)
    if monto <= 0 or monto > pedido.saldo_pendiente + TOLERANCIA:
        raise HTTPException(status_code=400, detail=f"El monto debe estar entre 1 y el saldo pendiente ({_r(pedido.saldo_pendiente)})")
    _solicitar(pedido, monto)
    db.commit()
    db.refresh(pedido)
    return pedido

def cancelar_pago_pendiente(db: Session, pedido_id: int) -> Pedido:
    """El cliente ya no pagará por transferencia (por ejemplo, prefiere efectivo): se quita la solicitud."""
    pedido = obtener_pedido(db, pedido_id, bloquear=True)
    if pedido.estado_pago == "PENDIENTE_PAGO_QR":
        raise HTTPException(status_code=400, detail="Es el pago inicial del pedido: si el cliente no paga, anula el pedido.")
    pedido.pago_pendiente_monto = None
    pedido.pasarela_referencia = None
    pedido.qr_pago_url = None  # Sin esto el pedido seguía guardando el QR del cobro cancelado
    db.commit()
    db.refresh(pedido)
    return pedido

def confirmar_y_descontar_pago(db: Session, pedido_id: int, confirmacion: ConfirmacionPago, usuario_id: Optional[str] = None):
    pedido = obtener_pedido(db, pedido_id, bloquear=True)
    if confirmacion.pago_id:
        previo = db.query(HistorialPago).filter(HistorialPago.referencia_externa == confirmacion.pago_id).first()
        if previo:
            if previo.pedido_id != pedido.id:
                raise HTTPException(status_code=409, detail="Ese pago ya fue aplicado a otro pedido")
            db.rollback()
            return obtener_pedido(db, pedido_id)  # Confirmación repetida: no se duplica
    _procesar_pago(db, pedido, confirmacion.monto, confirmacion.metodo_pago,
                   url_comprobante=confirmacion.url_comprobante, referencia_externa=confirmacion.pago_id, usuario_id=usuario_id)
    db.refresh(pedido)
    return pedido

# ============================================================ preparación
def cambiar_estado_preparacion(db: Session, pedido_id: int, estado: str, usuario_id: str):
    pedido = obtener_pedido(db, pedido_id, bloquear=True)
    _exigir_no_anulado(pedido)
    if pedido.estado_pago not in ("ABONADO", "PAGADO_TOTAL"):
        raise HTTPException(status_code=400, detail="Solo se prepara un pedido con pago registrado (abono o pago total)")
    if pedido.estado_logistico == "ENTREGADO":
        raise HTTPException(status_code=400, detail="El pedido ya fue entregado")
    _registrar_estado(db, pedido, "estado_preparacion", estado, usuario_id)
    db.commit()
    if estado == "LISTO":
        avisar_cliente(pedido, "LISTO")
    db.refresh(pedido)
    return pedido

def avisar_cliente(pedido: Pedido, estado: str, monto_pagado: Optional[float] = None) -> str:
    """Aviso por WhatsApp al cliente (LISTO, PAGO_CONFIRMADO, RECORDATORIO).
    Devuelve 'enviado', 'sin_telefono' o 'fallo'. Un fallo nunca afecta al pedido."""
    try:
        contacto = integ.obtener_contacto_cliente(pedido.cliente_id)
        telefono = integ.normalizar_telefono_whatsapp(contacto.get("telefono"))
        if not telefono:
            return "sin_telefono"
        try:
            sucursal = integ.obtener_sucursal_publica(pedido.id_sucursal) if pedido.id_sucursal is not None else None
        except HTTPException:
            sucursal = None  # El aviso sale igual, solo sin los datos de la sucursal
        fecha = None
        if pedido.fecha_entrega_programada:
            fecha = pedido.fecha_entrega_programada.replace(tzinfo=timezone.utc).astimezone(BOGOTA).strftime("%d/%m/%Y %I:%M %p")
        ok = integ.notificar_bot("notificar-estado", {
            "pedido_id": pedido.id, "telefono": telefono,
            "nombre_cliente": contacto.get("nombre") or "Cliente", "estado": estado,
            "tipo_entrega": pedido.tipo_entrega or "RECOGER",
            "sucursal_nombre": (sucursal or {}).get("nombre"),
            "sucursal_direccion": (sucursal or {}).get("direccion"),
            "fecha_entrega": fecha,
            "saldo_pendiente": float(pedido.saldo_pendiente or 0.0),
            "monto_pagado": monto_pagado,
            "entregado": pedido.estado_logistico == "ENTREGADO",
        })
        return "enviado" if ok else "fallo"
    except Exception as e:
        logger.warning("Pedido %s: no se pudo avisar al cliente: %s", pedido.id, e)
        return "fallo"

# ====================================== cambios del pedido por parte del cliente o del personal
def _resumen_entrega(pedido: Pedido) -> str:
    fecha = pedido.fecha_entrega_programada.isoformat() if pedido.fecha_entrega_programada else "-"
    return f"{pedido.tipo_entrega or 'RECOGER'} | {fecha} | {pedido.direccion_entrega or '-'}"

def modificar_entrega(db: Session, pedido_id: int, datos: EntregaUpdate, usuario: dict) -> Pedido:
    """Cambia fecha, tipo de entrega, dirección o notas de un pedido que aún no se entrega.
    El cliente solo puede mientras la cocina no lo haya empezado, y con las mismas reglas que al comprar."""
    pedido = obtener_pedido(db, pedido_id, bloquear=True)
    _exigir_no_anulado(pedido)
    if pedido.estado_logistico == "ENTREGADO":
        raise HTTPException(status_code=400, detail="El pedido ya fue entregado")
    if usuario["rol"] == "CLIENTE" and pedido.estado_preparacion != "EN_ESPERA":
        raise HTTPException(status_code=400, detail="Tu pedido ya está en preparación. Comunícate con la tienda para cambiarlo.")
    cambios = datos.model_dump(exclude_unset=True)
    if not cambios:
        raise HTTPException(status_code=400, detail="No indicaste nada para cambiar")

    anterior = _resumen_entrega(pedido)
    tipo = cambios.get("tipo_entrega", pedido.tipo_entrega)
    direccion = cambios.get("direccion_entrega", pedido.direccion_entrega)
    if tipo == "DOMICILIO" and not direccion:
        raise HTTPException(status_code=400, detail="Un pedido a domicilio necesita direccion_entrega")

    if cambios.get("fecha_entrega_programada") is not None:
        fecha = _a_utc_naive(cambios["fecha_entrega_programada"])
        if fecha < datetime.utcnow() - timedelta(minutes=5):
            raise HTTPException(status_code=400, detail="La fecha de entrega ya pasó")
        if pedido.origen == "ECOMMERCE":
            sucursal = integ.obtener_sucursal_publica(pedido.id_sucursal)
            if sucursal is None:
                raise HTTPException(status_code=400, detail="La sucursal del pedido ya no está disponible. Comunícate con la tienda.")
            _validar_fecha_web(sucursal, fecha)
        pedido.fecha_entrega_programada = fecha
        pedido.recordatorio_enviado = False  # Se vuelve a recordar para la fecha nueva
    pedido.tipo_entrega, pedido.direccion_entrega = tipo, direccion
    if "notas" in cambios:
        pedido.notas = cambios["notas"]
    db.add(HistorialEstado(pedido_id=pedido.id, campo="entrega", valor_anterior=anterior,
                           valor_nuevo=_resumen_entrega(pedido), usuario_id=str(usuario["id"])))
    db.commit()
    db.refresh(pedido)
    return pedido

def cancelar_por_cliente(db: Session, pedido_id: int, usuario_id: str) -> Pedido:
    """El cliente cancela su pedido solo si todavía no pagó nada. Con pago, debe hablar con la tienda (reembolso)."""
    pedido = obtener_pedido(db, pedido_id)
    if pedido.anulado:
        return pedido
    if (pedido.total_abonado or 0) > 0 or pedido.estado_pago not in ("PENDIENTE", "PENDIENTE_PAGO_QR"):
        raise HTTPException(status_code=400, detail="Este pedido ya tiene un pago registrado. Comunícate con la tienda para cancelarlo.")
    return anular_pedido(db, pedido_id, "Cancelado por el cliente", usuario_id)

# ================================================================== panel
def panel(db: Session, id_sucursal: Optional[int] = None) -> dict:
    """Contadores para el tablero del personal: qué requiere atención ahora."""
    ahora = datetime.utcnow()
    hoy = datetime.now(BOGOTA).date()
    inicio_hoy = datetime(hoy.year, hoy.month, hoy.day, tzinfo=BOGOTA).astimezone(timezone.utc).replace(tzinfo=None)
    fin_hoy = inicio_hoy + timedelta(days=1)

    base = db.query(Pedido).filter(Pedido.anulado.isnot(True))
    if id_sucursal is not None:
        base = base.filter(Pedido.id_sucursal == id_sucursal)
    activos = base.filter(Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]), Pedido.estado_logistico != "ENTREGADO")
    return {
        "esperando_pago": base.filter(Pedido.estado_pago.in_(["PENDIENTE", "PENDIENTE_PAGO_QR"])).count(),
        "por_preparar": activos.filter(Pedido.estado_preparacion != "LISTO").count(),
        "listos_por_entregar": activos.filter(Pedido.estado_preparacion == "LISTO").count(),
        "para_hoy": activos.filter(Pedido.fecha_entrega_programada >= inicio_hoy, Pedido.fecha_entrega_programada < fin_hoy).count(),
        "atrasados": activos.filter(Pedido.fecha_entrega_programada < ahora, Pedido.fecha_entrega_programada < inicio_hoy).count(),
        "con_saldo_pendiente": activos.filter(Pedido.saldo_pendiente > 0).count(),
        "facturas_con_error": base.filter(Pedido.factura_estado == "ERROR").count(),
    }

# ================================================================ entrega
def entregar_pedido_y_saldar(db: Session, pedido_id: int, metodo_pago_final: str = "EFECTIVO", usuario_id: Optional[str] = None):
    pedido = obtener_pedido(db, pedido_id, bloquear=True)
    _exigir_no_anulado(pedido)
    if pedido.estado_logistico == "ENTREGADO":
        db.rollback()
        return obtener_pedido(db, pedido_id)  # Idempotente
    if pedido.estado_pago == "PENDIENTE_PAGO_QR":
        raise HTTPException(status_code=400, detail="El pago digital de este pedido aún no está confirmado")
    if pedido.estado_preparacion != "LISTO":
        raise HTTPException(status_code=400, detail="Cocina todavía no ha marcado este pedido como listo")
    if pedido.pago_pendiente_monto:
        raise HTTPException(status_code=400, detail="Hay una transferencia pendiente: espera a que llegue el pago o cancélala")

    metodo = metodo_pago_final.upper()
    if metodo not in METODOS_PAGO:
        raise HTTPException(status_code=400, detail="El método de pago debe ser EFECTIVO o TRANSFERENCIA")
    if metodo in METODOS_DIFERIDOS and pedido.saldo_pendiente > TOLERANCIA:
        # El saldo se paga por Factus Pay: se solicita y el pedido se entrega cuando llegue el pago
        _solicitar(pedido, pedido.saldo_pendiente)
        db.commit()
        db.refresh(pedido)
        return pedido
    if pedido.saldo_pendiente > TOLERANCIA:
        _procesar_pago(db, pedido, pedido.saldo_pendiente, metodo, usuario_id=usuario_id, avisar=False)

    _registrar_estado(db, pedido, "estado_logistico", "ENTREGADO", usuario_id)
    db.commit()

    try:
        contacto = integ.obtener_contacto_cliente(pedido.cliente_id)
        telefono = integ.normalizar_telefono_whatsapp(contacto.get("telefono"))
        if not telefono:
            logger.info("Pedido #%s: el cliente no tiene un teléfono válido, no se envía la encuesta.", pedido.id)
        else:
            # Las reseñas del catálogo van por producto, no por presentación
            producto_id = integ.info_catalogo(pedido.detalles[0].presentacion_id)["producto_id"]
            integ.notificar_bot("notificar-entrega", {
                "pedido_id": pedido.id, "producto_id_principal": producto_id, "cliente_id": str(pedido.cliente_id),
                "nombre_cliente": contacto.get("nombre") or "Cliente", "telefono": telefono,
            })
    except Exception as e:
        logger.warning("No se pudo notificar la entrega al bot: %s", e)

    db.refresh(pedido)
    return pedido

# ============================================================== anulación
def anular_pedido(db: Session, pedido_id: int, motivo: str, usuario_id: str):
    """Anula un pedido no entregado. Si ya tenía factura, emite la nota crédito en la DIAN antes de anular."""
    pedido = obtener_pedido(db, pedido_id, bloquear=True)
    if pedido.anulado:
        db.rollback()
        return obtener_pedido(db, pedido_id)  # Idempotente
    if pedido.estado_logistico == "ENTREGADO":
        raise HTTPException(status_code=400, detail="Un pedido entregado no se puede anular desde aquí")

    if pedido.cufe:
        nc = integ.emitir_nota_credito(pedido, f"Anulación pedido #{pedido.id}: {motivo}")
        if not nc.get("ok"):
            # No se anula localmente algo que la DIAN todavía considera facturado
            raise HTTPException(status_code=502, detail=f"No se pudo emitir la nota crédito en Factus: {nc.get('error')}")
        pedido.nota_credito_numero = nc.get("number")
        pedido.nota_credito_cufe = nc.get("cufe")
        pedido.nota_credito_respuesta = json.dumps(nc.get("raw"), ensure_ascii=False)

    pedido.anulado = True
    pedido.motivo_anulacion = motivo
    pedido.fecha_anulacion = datetime.utcnow()
    pedido.anulado_por = usuario_id
    _registrar_estado(db, pedido, "estado_pago", "ANULADO", usuario_id)
    db.commit()
    if pedido.venta_vitrina:
        integ.devolver_vitrina(pedido.id)  # las unidades apartadas vuelven a la vitrina (idempotente)

    # Devolver inventario, reversar finanzas y puntos (lo que falle se reintenta solo)
    try:
        sincronizar_pedido(db, pedido)
    except Exception as e:
        db.rollback()
        logger.exception("Pedido %s: reversos pendientes tras anular: %s", pedido.id, e)
    db.refresh(pedido)
    return pedido

# ============================================================== facturas
def reintentar_factura(db: Session, pedido_id: int):
    pedido = obtener_pedido(db, pedido_id, bloquear=True)
    _exigir_no_anulado(pedido)
    if pedido.estado_pago != "PAGADO_TOTAL":
        raise HTTPException(status_code=400, detail="Solo se factura un pedido con pago total.")
    if pedido.cufe:
        raise HTTPException(status_code=400, detail="Este pedido ya tiene factura emitida.")
    # Si el cliente no la había pedido y después sí la quiere, desde aquí se emite
    pedido.requiere_factura = True
    facturar(pedido)
    db.commit()
    return obtener_detalle_factura(db, pedido_id)

def obtener_detalle_factura(db: Session, pedido_id: int):
    """Devuelve lo guardado en la BD sobre la factura, incluida la respuesta cruda de Factus."""
    p = obtener_pedido(db, pedido_id)

    def _json(texto):
        if not texto:
            return None
        try:
            return json.loads(texto)
        except ValueError:
            return texto

    return {
        "pedido_id": p.id,
        "estado_pago": p.estado_pago,
        "factura_estado": p.factura_estado,
        "factura_intentos": p.factura_intentos,
        "numero_factura_dian": p.numero_factura_dian,
        "cufe": p.cufe,
        "qr_factus": p.qr_factus,
        "factura_url": p.factura_url,
        "factura_error": p.factura_error,
        "respuesta_factus": _json(p.factura_respuesta),
        "facturar_a": _json(p.facturar_a),
        "anulado": p.anulado,
        "nota_credito_numero": p.nota_credito_numero,
        "nota_credito_cufe": p.nota_credito_cufe,
        "respuesta_nota_credito": _json(p.nota_credito_respuesta),
    }

def obtener_factura_dian(db: Session, pedido_id: int, formato: str = "pdf"):
    if formato not in ("pdf", "xml"):
        raise HTTPException(status_code=400, detail="formato debe ser 'pdf' o 'xml'")
    pedido = obtener_pedido(db, pedido_id)
    if not pedido.numero_factura_dian:
        raise HTTPException(status_code=400, detail="Este pedido aún no tiene factura electrónica emitida.")
    return integ.descargar_documento_factus(pedido.numero_factura_dian, formato)

# ============================================================== consultas
def listar_pedidos(db: Session, estado_pago=None, origen=None, estado_preparacion=None, estado_logistico=None,
                   cliente_id=None, id_sucursal=None, factura_estado=None, desde=None, hasta=None,
                   incluir_anulados=True, skip=0, limit=50):
    query = db.query(Pedido)
    if estado_pago:
        query = query.filter(Pedido.estado_pago == estado_pago.upper())
    if origen:
        query = query.filter(Pedido.origen == origen.upper())
    if estado_preparacion:
        query = query.filter(Pedido.estado_preparacion == estado_preparacion.upper())
    if estado_logistico:
        query = query.filter(Pedido.estado_logistico == estado_logistico.upper())
    if cliente_id:
        query = query.filter(Pedido.cliente_id == cliente_id)
    if id_sucursal is not None:
        query = query.filter(Pedido.id_sucursal == id_sucursal)
    if factura_estado:
        query = query.filter(Pedido.factura_estado == factura_estado.upper())
    if desde:
        query = query.filter(Pedido.fecha_creacion >= desde)
    if hasta:
        query = query.filter(Pedido.fecha_creacion <= hasta)
    if not incluir_anulados:
        query = query.filter(Pedido.anulado.isnot(True))
    total = query.count()
    items = query.order_by(Pedido.id.desc()).offset(max(skip, 0)).limit(max(1, min(limit, 200))).all()
    return {"total": total, "skip": skip, "limit": limit, "items": items}

def cola_de_cocina(db: Session, id_sucursal: Optional[int] = None):
    """Pedidos pagados (o con abono) que todavía hay que preparar, los más urgentes primero."""
    query = db.query(Pedido).filter(
        Pedido.anulado.isnot(True),
        Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]),
        Pedido.estado_preparacion != "LISTO",
        Pedido.estado_logistico != "ENTREGADO",
    )
    if id_sucursal is not None:
        query = query.filter(Pedido.id_sucursal == id_sucursal)
    return query.order_by(Pedido.fecha_entrega_programada.asc().nullslast(), Pedido.fecha_creacion.asc()).limit(200).all()

def tablero_cocina(db: Session, id_sucursal: Optional[int] = None) -> dict:
    """Pedidos a preparar agrupados por cuándo se entregan, para que la pastelera priorice lo del día.

    Franjas (en hora de Colombia): atrasados, hoy, manana, proximos y sin_fecha (ventas directas de mostrador).
    Hoy, mañana y próximos incluyen los que ya están LISTO, para ver lo terminado de cada día.
    En atrasados y sin_fecha solo entra lo que la cocina todavía debe: un pedido de días pasados que ya está
    LISTO solo espera a que el cliente lo recoja, y eso se gestiona en Pedidos, no en la cocina.
    """
    hoy = datetime.now(BOGOTA).date()

    def inicio(dia):
        return datetime(dia.year, dia.month, dia.day, tzinfo=BOGOTA).astimezone(timezone.utc).replace(tzinfo=None)

    ini_hoy, ini_man, ini_pasado = inicio(hoy), inicio(hoy + timedelta(days=1)), inicio(hoy + timedelta(days=2))

    query = db.query(Pedido).filter(
        Pedido.anulado.isnot(True),
        Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]),
        Pedido.estado_logistico != "ENTREGADO",
    )
    if id_sucursal is not None:
        query = query.filter(Pedido.id_sucursal == id_sucursal)
    pedidos = query.order_by(Pedido.fecha_entrega_programada.asc().nullslast(), Pedido.fecha_creacion.asc()).limit(300).all()

    grupos = {"atrasados": [], "hoy": [], "manana": [], "proximos": [], "sin_fecha": []}
    for p in pedidos:
        f = p.fecha_entrega_programada
        listo = p.estado_preparacion == "LISTO"
        if f is None:
            if not listo:
                grupos["sin_fecha"].append(p)      # Venta directa de mostrador
        elif f < ini_hoy:
            if not listo:
                grupos["atrasados"].append(p)       # Debió estar listo y la cocina no lo ha terminado
        elif f < ini_man:
            grupos["hoy"].append(p)
        elif f < ini_pasado:
            grupos["manana"].append(p)
        else:
            grupos["proximos"].append(p)
    return grupos

def historial_de_estados(db: Session, pedido_id: int):
    return db.query(HistorialEstado).filter(HistorialEstado.pedido_id == pedido_id).order_by(HistorialEstado.id).all()
