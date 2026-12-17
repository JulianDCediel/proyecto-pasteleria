from typing import Optional
from pydantic import BaseModel, Field, field_validator

# Logo como data URL (data:image/png;base64,...). ~500 KB de imagen máximo.
MAX_LOGO_CHARS = 700_000
TIPOS_LOGO = ("data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,", "data:image/gif;base64,")
COLOR_HEX = r"^#[0-9a-fA-F]{6}$"


class ConfiguracionTienda(BaseModel):
    """Apariencia y datos de contacto de la tienda web. Permite que cualquier pastelería use la plataforma."""

    # Identidad
    nombre: str = Field("Mi Pastelería", min_length=1, max_length=60)
    nombre_corto: str = Field("Mi Pastelería", min_length=1, max_length=30, description="Se muestra en el encabezado")
    emoji: str = Field("🍰", max_length=8, description="Ícono si no hay logo")
    logo: Optional[str] = Field(None, description="Imagen en data URL (png, jpg, webp o gif)")
    color_primario: str = Field("#E84C7E", pattern=COLOR_HEX)

    # Portada (inicio de la tienda)
    etiqueta_portada: str = Field("Pastelería artesanal", max_length=60)
    titulo_portada: str = Field("Endulza tus momentos con", max_length=120)
    subtitulo_portada: str = Field(
        "Tortas y postres hechos por encargo, con el cariño de siempre. "
        "Pide hoy y recógelo en tu sucursal el día que elijas.",
        max_length=300,
    )

    # Entregas
    domicilio_habilitado: bool = Field(False, description="Si es False la tienda solo ofrece recoger en sucursal")
    domicilio_nota: str = Field("", max_length=200, description="Ej. 'Solo en Bogotá. El costo se acuerda por WhatsApp.'")

    # Correo de la factura que recibe quien compra.
    # Variables disponibles: {cliente} {tienda} {pedido} {factura}
    correo_asunto: str = Field("Tu factura de {tienda} - Pedido #{pedido}", min_length=1, max_length=150)
    correo_mensaje: str = Field(
        "¡Gracias por tu compra! Adjuntamos la factura electrónica de tu pedido #{pedido}.",
        min_length=1, max_length=1000,
    )
    correo_firma: str = Field("Con cariño,\nEquipo {tienda}", max_length=200)

    # Pie de página y contacto
    descripcion: str = Field("Tortas y postres artesanales hechos por encargo, con el cariño de siempre.", max_length=300)
    mensaje_pie: str = Field("Hecho con cariño 💗", max_length=80)
    telefono: Optional[str] = Field(None, max_length=30)
    whatsapp: Optional[str] = Field(None, max_length=30)
    email: Optional[str] = Field(None, max_length=120)
    direccion: Optional[str] = Field(None, max_length=200)
    instagram: Optional[str] = Field(None, max_length=200)
    facebook: Optional[str] = Field(None, max_length=200)

    @field_validator("logo")
    @classmethod
    def validar_logo(cls, v: Optional[str]) -> Optional[str]:
        if not v:
            return None
        if not v.startswith(TIPOS_LOGO):
            raise ValueError("El logo debe ser una imagen PNG, JPG, WEBP o GIF")
        if len(v) > MAX_LOGO_CHARS:
            raise ValueError("El logo es muy pesado (máximo ~500 KB)")
        return v

    @field_validator("telefono", "whatsapp", "email", "direccion", "instagram", "facebook")
    @classmethod
    def vacio_a_none(cls, v: Optional[str]) -> Optional[str]:
        v = (v or "").strip()
        return v or None
