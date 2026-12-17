export interface RecetaItem {
  id: number;
  insumo_id: number;
  cantidad_requerida: number;
}
export interface Presentacion {
  id: number;
  nombre_presentacion: string;
  precio: number;
  iva_porcentaje: number;
  activo: boolean;
  recetas: RecetaItem[];
}
export interface Insumo {
  id: number;
  nombre: string;
  unidad_medida: string;
}
export interface ImagenProducto {
  id: number;
  url: string;
}
export interface Producto {
  id: number;
  nombre: string;
  descripcion: string | null;
  categoria: string | null;
  activo: boolean;
  imagenes: ImagenProducto[];
  presentaciones: Presentacion[];
}
