import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Produccion from "@/components/produccion/Produccion";

// Plan de producción: qué hay que preparar cada día y cuántos insumos consume.
export default function ProduccionPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "produccion")) redirect("/panel");
  return <Produccion />;
}
