import type { Rol } from "./sesion";

/**
 * Qué módulos ve cada rol en el panel. Única fuente de verdad del menú.
 * OJO: esto solo decide la navegación. La seguridad real la impone el backend en cada ruta.
 */
export type Modulo =
  | "pos"
  | "pedidos"
  | "cocina"
  | "caja"
  | "produccion"
  | "catalogo"
  | "inventario"
  | "clientes"
  | "finanzas"
  | "rrhh"
  | "nomina"
  | "usuarios"
  | "reportes"
  | "tienda"
  | "vitrina";

export const MODULOS: Record<Modulo, { titulo: string; ruta: string; roles: Rol[] }> = {
  pos: { titulo: "Punto de venta", ruta: "/pos", roles: ["CEO", "GERENTE", "VENDEDOR"] },
  pedidos: { titulo: "Pedidos", ruta: "/pedidos", roles: ["CEO", "GERENTE", "VENDEDOR", "CONTADOR"] },
  cocina: { titulo: "Cocina", ruta: "/cocina", roles: ["CEO", "GERENTE", "VENDEDOR", "PASTELERA"] },
  vitrina: { titulo: "Vitrina", ruta: "/vitrina", roles: ["CEO", "GERENTE", "VENDEDOR", "PASTELERA"] },
  produccion: { titulo: "Producción", ruta: "/produccion", roles: ["CEO", "GERENTE", "PASTELERA"] },
  caja: { titulo: "Caja", ruta: "/caja", roles: ["CEO", "GERENTE", "VENDEDOR"] },
  clientes: { titulo: "Clientes", ruta: "/clientes", roles: ["CEO", "GERENTE", "VENDEDOR"] },
  catalogo: { titulo: "Catálogo", ruta: "/catalogo", roles: ["CEO", "GERENTE", "VENDEDOR", "PASTELERA", "CONTADOR"] },
  inventario: { titulo: "Inventario", ruta: "/inventario", roles: ["CEO", "GERENTE", "PASTELERA", "CONTADOR"] },
  reportes: { titulo: "Reportes", ruta: "/reportes", roles: ["CEO", "GERENTE", "CONTADOR"] },
  finanzas: { titulo: "Finanzas", ruta: "/finanzas", roles: ["CEO", "CONTADOR"] },
  rrhh: { titulo: "Recursos humanos", ruta: "/rrhh", roles: ["CEO", "GERENTE"] },
  nomina: { titulo: "Nómina", ruta: "/nomina", roles: ["CEO", "CONTADOR"] },
  usuarios: { titulo: "Usuarios", ruta: "/usuarios", roles: ["CEO", "GERENTE"] },
  tienda: { titulo: "Personalizar tienda", ruta: "/tienda", roles: ["CEO", "GERENTE"] },
};

/** Módulos visibles para un rol, en el orden de arriba. */
export function modulosDeRol(rol: Rol): { modulo: Modulo; titulo: string; ruta: string }[] {
  return (Object.entries(MODULOS) as [Modulo, (typeof MODULOS)[Modulo]][])
    .filter(([, m]) => m.roles.includes(rol))
    .map(([modulo, m]) => ({ modulo, titulo: m.titulo, ruta: m.ruta }));
}

export function puedeVer(rol: Rol, modulo: Modulo): boolean {
  return MODULOS[modulo].roles.includes(rol);
}

/** A dónde entra cada rol al iniciar sesión: su pantalla natural. */
export function rutaInicio(rol: Rol): string {
  const inicio: Record<Rol, string> = {
    VENDEDOR: "/pos",
    PASTELERA: "/cocina",
    CONTADOR: "/finanzas",
    GERENTE: "/panel",
    CEO: "/panel",
    CLIENTE: "/pos",
  };
  return inicio[rol] ?? "/pos";
}
