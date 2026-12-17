export interface StockSucursal {
  id: number;
  sucursal_id: number;
  cantidad: number;
}
export interface Insumo {
  id: number;
  nombre: string;
  unidad_medida: string;
  stock_minimo: number;
  activo: boolean;
  stocks: StockSucursal[];
}
export interface FilaStock {
  insumo_id: number;
  insumo: string;
  unidad_medida: string;
  sucursal_id: number;
  cantidad: number;
  stock_minimo: number;
  bajo_minimo: boolean;
}
export interface Movimiento {
  id: number;
  insumo_id: number;
  sucursal_id: number;
  tipo: string;
  cantidad: number;
  saldo_resultante: number;
  referencia: string | null;
  nota: string | null;
  fecha: string;
}
export interface Sucursal {
  id: number;
  nombre: string;
}
