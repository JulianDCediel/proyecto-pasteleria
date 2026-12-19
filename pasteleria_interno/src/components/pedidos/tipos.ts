export interface DetallePedido {
  id: number;
  presentacion_id: number;
  nombre_producto: string | null;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}
export interface Pago {
  id: number;
  monto: number;
  metodo_pago: string;
  estado: string;
  fecha_pago: string;
}
export interface HistorialEstado {
  campo: string;
  valor_anterior: string | null;
  valor_nuevo: string;
  usuario_id: string | null;
  fecha: string;
}
export interface Pedido {
  id: number;
  cliente_id: string | null;
  origen: string;
  id_sucursal: number | null;
  total_a_pagar: number;
  total_abonado: number;
  saldo_pendiente: number;
  estado_pago: string;
  estado_preparacion: string;
  estado_logistico: string;
  venta_vitrina?: boolean;
  pago_pendiente_monto?: number | null;
  pasarela_referencia?: string | null;
  qr_pago_url?: string | null;
  tipo_entrega: string | null;
  direccion_entrega: string | null;
  fecha_entrega_programada: string | null;
  notas: string | null;
  numero_factura_dian: string | null;
  factura_correo_enviado?: boolean | null;
  factura_estado: string | null;
  factura_error?: string | null;
  requiere_factura?: boolean | null;
  anulado: boolean;
  fecha_creacion: string;
  detalles: DetallePedido[];
  pagos: Pago[];
  historial_estados?: HistorialEstado[];
}
export interface ListaPedidos {
  total: number;
  skip: number;
  limit: number;
  items: Pedido[];
}
