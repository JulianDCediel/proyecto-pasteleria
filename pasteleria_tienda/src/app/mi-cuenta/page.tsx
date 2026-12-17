import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import MiCuenta from "@/components/MiCuenta";

export default function MiCuentaPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login?volver=/mi-cuenta");
  const nombre = sesion.usuario.nombre || "";
  return <MiCuenta nombreInicial={nombre} email={sesion.usuario.email} />;
}
