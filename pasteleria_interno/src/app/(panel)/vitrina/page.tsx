import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Vitrina from "@/components/vitrina/Vitrina";

// Vitrina: productos ya hechos listos para vender en mostrador ("para hoy" en el POS).
export default function VitrinaPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "vitrina")) redirect("/panel");

  const rol = sesion.usuario.rol;
  const sucursalFija = ["VENDEDOR", "PASTELERA"].includes(rol) ? sesion.usuario.id_sucursal ?? null : null;
  return <Vitrina sucursalFija={sucursalFija} puedeProducir={["CEO", "GERENTE", "PASTELERA"].includes(rol)} />;
}
