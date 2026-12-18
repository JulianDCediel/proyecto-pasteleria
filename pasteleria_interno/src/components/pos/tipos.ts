export interface Presentacion {
  id: number;
  nombre: string;
  precio: number;
}
export interface Producto {
  id: number;
  nombre: string;
  descripcion: string | null;
  categoria: string | null;
  imagen: string | null;
  imagenes: string[];
  presentaciones: Presentacion[];
}
export interface LineaTicket {
  presentacionId: number;
  productoNombre: string;
  presentacionNombre: string;
  precio: number;
  cantidad: number;
}
export interface Cliente {
  id: string;
  nombre?: string | null;
  email: string;
  telefono?: string | null;
  tipo_documento?: string | null;
  numero_documento?: string | null;
}
export interface FacturarA {
  tipo_documento: "CC" | "NIT" | "CE" | "TI" | "PASAPORTE";
  numero_documento: string;
  nombre: string;
  email?: string;
  telefono?: string;
}
