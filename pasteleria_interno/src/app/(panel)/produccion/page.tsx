import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Produccion from "@/components/produccion/Produccion";

// Plan de producción: qué hay que preparar cada día y cuántos insumos consume.
export default function ProduccionPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "produccion")) redirect("/panel");
  // CEO y GERENTE ven todas las sucursales y pueden filtrar; la pastelera solo ve la suya.
  const veTodas = sesion.usuario.rol === "CEO" || sesion.usuario.rol === "GERENTE";
  return <Produccion veTodas={veTodas} miSucursal={sesion.usuario.id_sucursal ?? null} />;
}
