import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Finanzas from "@/components/finanzas/Finanzas";

// Finanzas: resumen de ingresos/egresos, movimientos manuales y anulaciones (solo CEO anula).
export default function FinanzasPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "finanzas")) redirect("/panel");
  return <Finanzas puedeReversar={sesion.usuario.rol === "CEO"} />;
}
