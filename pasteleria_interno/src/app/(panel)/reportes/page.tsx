import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Reportes from "@/components/reportes/Reportes";

// Reportes de ventas: resumen del periodo, top de productos y ventas por día.
export default function ReportesPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "reportes")) redirect("/panel");
  return <Reportes sucursalFija={sesion.usuario.id_sucursal ?? null} />;
}
