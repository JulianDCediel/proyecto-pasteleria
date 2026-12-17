import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { modulosDeRol } from "@/lib/permisos";
import MenuLateral from "@/components/MenuLateral";

// Layout de todo el panel: exige sesión y arma el menú según el rol.
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");

  const modulos = modulosDeRol(sesion.usuario.rol);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <MenuLateral usuario={sesion.usuario} modulos={modulos} />
      <main className="flex-1 overflow-x-hidden">{children}</main>
    </div>
  );
}
