import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import RecursosHumanos from "@/components/rrhh/RecursosHumanos";

// Recursos humanos: empleados, sucursales y calendario de días cerrados. Solo CEO/GERENTE.
export default function RrhhPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "rrhh")) redirect("/panel");
  return <RecursosHumanos />;
}
