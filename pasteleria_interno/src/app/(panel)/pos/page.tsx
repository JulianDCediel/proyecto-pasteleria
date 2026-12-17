import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import PuntoDeVenta from "@/components/pos/PuntoDeVenta";

// Pantalla del POS. Valida rol en el servidor; la operación la hace el componente cliente contra /api/pos/*.
export default function PosPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "pos")) redirect("/panel");

  // Un VENDEDOR vende siempre en su sucursal (viene en el token). CEO/GERENTE deben elegirla.
  const esVendedor = sesion.usuario.rol === "VENDEDOR";
  return (
    <PuntoDeVenta
      sucursalFija={esVendedor ? sesion.usuario.id_sucursal ?? null : null}
      debeElegirSucursal={!esVendedor}
    />
  );
}
