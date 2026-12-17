// Tipos compartidos del catálogo y carrito de la tienda.

export interface Presentacion {
  id: number;
  nombre_presentacion: string;
  precio: number;
  iva_porcentaje?: number;
}

export interface Producto {
  id: number;
  nombre: string;
  descripcion?: string | null;
  categoria?: string | null;
  imagenes?: string[];
  presentaciones?: Presentacion[];
  precio_min?: number;
  precio_max?: number;
  promedio_calificacion?: number;
  total_resenas?: number;
}

export interface ItemCarrito {
  presentacionId: number;
  productoId: number;
  productoNombre: string;
  presentacionNombre: string;
  precio: number;
  cantidad: number;
  imagen?: string | null;
}

export interface Sucursal {
  id: number;
  nombre: string;
  direccion?: string | null;
  ciudad?: string | null;
  telefono?: string | null;
  dias_atencion?: string;
  hora_apertura?: string;
  hora_cierre?: string;
}

export interface ReglasPedidoWeb {
  anticipacion_minima_dias: number;
  anticipacion_maxima_dias: number;
  primera_fecha_disponible: string;
  ultima_fecha_disponible: string;
}

export interface Calendario {
  sucursal_id: number;
  dias_atencion: number[];
  hora_apertura: string;
  hora_cierre: string;
  fechas_cerradas: { fecha: string; motivo: string }[];
}

/** Apariencia de la tienda: se edita en el panel interno (módulo "Personalizar tienda"). */
export interface ConfigTienda {
  nombre: string;
  nombre_corto: string;
  emoji: string;
  logo?: string | null;
  color_primario: string;
  etiqueta_portada: string;
  titulo_portada: string;
  subtitulo_portada: string;
  descripcion: string;
  mensaje_pie: string;
  domicilio_habilitado: boolean;
  domicilio_nota: string;
  telefono?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  direccion?: string | null;
  instagram?: string | null;
  facebook?: string | null;
}
