import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Clientes from "@/components/clientes/Clientes";

// Directorio de clientes de fidelización: perfil, puntos, nivel e historial.
// El ajuste manual de puntos lo permite el backend solo a CEO/GERENTE; aquí ocultamos el botón al resto.
export default function ClientesPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "clientes")) redirect("/panel");
  const puedeAjustar = sesion.usuario.rol === "CEO" || sesion.usuario.rol === "GERENTE";
  return <Clientes puedeAjustar={puedeAjustar} />;
}
