import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Usuarios from "@/components/usuarios/Usuarios";

// Administración de personal: alta, edición, roles y activación. Solo CEO/GERENTE.
export default function UsuariosPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "usuarios")) redirect("/panel");
  return <Usuarios esCEO={sesion.usuario.rol === "CEO"} />;
}
