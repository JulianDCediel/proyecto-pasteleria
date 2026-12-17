import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Caja from "@/components/caja/Caja";

// Caja del POS: abrir turno con base, ver lo vendido y cerrar con arqueo del efectivo.
export default function CajaPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "caja")) redirect("/panel");

  // El vendedor abre en su sucursal (del token); CEO/GERENTE deben elegirla.
  const esVendedor = sesion.usuario.rol === "VENDEDOR";
  return <Caja debeElegirSucursal={!esVendedor} />;
}
