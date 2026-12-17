import logging
import time
import uuid
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from api.routes import router as gateway_router, estado_servicios, ip_cliente
from core.config import settings
from core import limiter

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("gateway")

app = FastAPI(title=settings.PROJECT_NAME)

@app.middleware("http")
async def control_de_acceso(request: Request, call_next):
    """Id de petición, límite de peticiones por IP y log de acceso."""
    request.state.request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    inicio = time.perf_counter()
    ip = ip_cliente(request)

    if settings.RATE_LIMIT_ACTIVO and request.method != "OPTIONS" and request.url.path != "/health":
        sensible = limiter.es_sensible(request.method, request.url.path)
        limite = settings.RATE_LIMIT_SENSIBLE_POR_MINUTO if sensible else settings.RATE_LIMIT_GENERAL_POR_MINUTO
        ok, espera = limiter.permitir(f"{'s' if sensible else 'g'}:{ip}", limite)
        if not ok:
            logger.warning("429 %s %s ip=%s id=%s", request.method, request.url.path, ip, request.state.request_id)
            return JSONResponse(
                status_code=429,
                content={"detail": "Demasiadas peticiones. Intenta de nuevo en unos segundos."},
                headers={"Retry-After": str(espera), "X-Request-ID": request.state.request_id},
            )

    response = await call_next(request)
    response.headers["X-Request-ID"] = request.state.request_id
    if request.url.path != "/health":
        logger.info("%s %s -> %s %.0fms ip=%s id=%s", request.method, request.url.path, response.status_code,
                    (time.perf_counter() - inicio) * 1000, ip, request.state.request_id)
    return response

# El CORS se agrega al final para que quede como capa más externa (responde los preflight antes del límite)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID", "Retry-After"],
)

@app.get("/health")
def health_check():
    return {"status": "Gateway online"}

@app.get("/health/servicios")
async def health_servicios():
    """Estado de todos los microservicios (para monitoreo)."""
    return await estado_servicios()

app.include_router(gateway_router)
