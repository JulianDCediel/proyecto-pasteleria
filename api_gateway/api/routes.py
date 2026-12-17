import asyncio
import logging
import re
import time
from fastapi import APIRouter, Request, Response, HTTPException
import httpx
from core.config import settings

logger = logging.getLogger("gateway")
router = APIRouter()

SERVICES = {
    "auth": settings.AUTH_SERVICE_URL,
    "inventario": settings.INVENTARIO_URL,
    "rrhh": settings.RRHH_URL,
    "ventas": settings.VENTAS_URL, 
    "catalogo": settings.CATALOGO_URL, 
    "clientes": settings.CLIENTES_URL, 
    "finanzas": settings.FINANZAS_URL, 
    "bot": settings.BOT_URL,
}

HEADERS_NO_REENVIAR = {"host", "content-length", "connection", "x-internal-key", "x-request-id"}
# httpx ya descomprime el cuerpo: reenviar estas cabeceras corrompería la respuesta
HEADERS_RESPUESTA_EXCLUIDOS = {"content-length", "content-encoding", "transfer-encoding", "connection"}

# Rutas pensadas SOLO para la comunicación entre servicios: nunca se exponen hacia afuera.
# (Además exigen X-Internal-Key; esto es una segunda barrera.)
RUTAS_INTERNAS = [
    re.compile(r".*/internal(/|$)"),
    re.compile(r"^inventario/(descontar-venta|devolver-venta)$"),
    re.compile(r"^inventario/presentaciones/\d+/info$"),
    re.compile(r"^finanzas/(registrar|reversar-por-clave)$"),
    re.compile(r"^bot/(notificar-entrega|notificar-estado)$"),
]

def ip_cliente(request: Request) -> str:
    if settings.CONFIAR_EN_PROXY:
        reenviada = request.headers.get("x-forwarded-for")
        if reenviada:
            return reenviada.split(",")[0].strip()
    return request.client.host if request.client else "desconocida"

async def _reenviar(request: Request, url: str, servicio: str) -> Response:
    body = await request.body()
    headers = {k: v for k, v in request.headers.items() if k.lower() not in HEADERS_NO_REENVIAR}
    headers["X-Request-ID"] = getattr(request.state, "request_id", "")
    headers["X-Forwarded-For"] = ip_cliente(request)

    async with httpx.AsyncClient(timeout=settings.TIMEOUT_SEGUNDOS) as client:
        try:
            response = await client.request(
                method=request.method, url=url, headers=headers, content=body, params=request.query_params
            )
        except httpx.TimeoutException:
            raise HTTPException(status_code=504, detail=f"El servicio '{servicio}' tardó demasiado en responder")
        except httpx.RequestError:
            raise HTTPException(status_code=503, detail=f"El servicio '{servicio}' no está disponible o está apagado")
    headers_respuesta = {k: v for k, v in response.headers.items() if k.lower() not in HEADERS_RESPUESTA_EXCLUIDOS}
    return Response(content=response.content, status_code=response.status_code, headers=headers_respuesta)

# Imágenes de productos: las sirve inventario en /static, se exponen por el gateway
@router.get("/static/{path:path}")
async def imagenes(path: str, request: Request):
    return await _reenviar(request, f"{settings.INVENTARIO_URL}/static/{path}", "inventario")

@router.api_route("/{service}/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def gateway_router(service: str, path: str, request: Request):
    if service not in SERVICES:
        raise HTTPException(status_code=404, detail="Microservicio no encontrado en el Gateway")
    if any(r.match(f"{service}/{path}") for r in RUTAS_INTERNAS):
        raise HTTPException(status_code=404, detail="Not Found")
    return await _reenviar(request, f"{SERVICES[service]}/{service}/{path}", service)

async def estado_servicios() -> dict:
    """Consulta /health de cada servicio en paralelo."""
    async def consultar(nombre: str, base: str):
        inicio = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                r = await client.get(f"{base}/health")
            return nombre, {"estado": "ok" if r.status_code == 200 else f"http_{r.status_code}",
                            "ms": round((time.perf_counter() - inicio) * 1000)}
        except Exception:
            return nombre, {"estado": "caido", "ms": None}
    resultados = await asyncio.gather(*(consultar(n, u) for n, u in SERVICES.items()))
    servicios = dict(resultados)
    return {"estado": "ok" if all(s["estado"] == "ok" for s in servicios.values()) else "degradado", "servicios": servicios}
