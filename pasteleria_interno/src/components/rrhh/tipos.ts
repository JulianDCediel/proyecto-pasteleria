export interface Empleado {
  id: number;
  user_id: string;
  nombres: string;
  apellidos: string;
  tipo_documento: string | null;
  numero_documento: string | null;
  email: string | null;
  telefono: string | null;
  cargo: string;
  salario: number;
  tipo_contrato: string;
  eps: string | null;
  arl: string | null;
  fecha_ingreso: string | null;
  fecha_retiro: string | null;
  motivo_retiro: string | null;
  id_sucursal: number | null;
  is_active: boolean;
}

export interface Sucursal {
  id: number;
  nombre: string;
  direccion: string | null;
  ciudad: string | null;
  telefono: string | null;
  activa: boolean;
  dias_atencion: string;
  hora_apertura: string;
  hora_cierre: string;
}

export interface DiaNoLaborable {
  id: number;
  fecha: string;
  motivo: string;
  sucursal_id: number | null;
}

export interface UsuarioLite {
  id: string;
  email: string;
  nombre: string | null;
  rol: string;
}
