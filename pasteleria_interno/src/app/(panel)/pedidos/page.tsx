import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import ListaPedidos from "@/components/pedidos/ListaPedidos";

// Pedidos del día: ver, cobrar saldo y entregar. El backend filtra por sucursal según el rol.
export default function PedidosPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "pedidos")) redirect("/panel");

  // Solo quien cobra/entrega (no el contador) actúa sobre los pedidos.
  const puedeOperar = ["CEO", "GERENTE", "VENDEDOR"].includes(sesion.usuario.rol);
  return <ListaPedidos puedeOperar={puedeOperar} />;
}
