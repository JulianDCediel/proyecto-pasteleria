import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Inventario from "@/components/inventario/Inventario";

// Inventario: insumos, stock por sucursal y kardex de movimientos.
export default function InventarioPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "inventario")) redirect("/panel");

  // Solo administración edita insumos y registra compras/ajustes.
  const puedeEditar = ["CEO", "GERENTE"].includes(sesion.usuario.rol);
  const sucursalFija = ["VENDEDOR", "PASTELERA"].includes(sesion.usuario.rol) ? sesion.usuario.id_sucursal ?? null : null;
  return <Inventario puedeEditar={puedeEditar} sucursalFija={sucursalFija} />;
}
