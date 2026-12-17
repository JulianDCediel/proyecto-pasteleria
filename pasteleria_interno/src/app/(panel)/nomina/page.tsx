import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Nomina from "@/components/nomina/Nomina";

// Nómina: pagos por periodo, cálculo de aportes de ley y comprobantes DIAN. Solo CEO/CONTADOR.
export default function NominaPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "nomina")) redirect("/panel");
  return <Nomina />;
}
