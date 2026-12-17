import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { rutaInicio } from "@/lib/permisos";

// La raíz manda a cada quien a su pantalla de inicio.
export default function Home() {
  const sesion = leerSesion();
  redirect(sesion ? rutaInicio(sesion.usuario.rol) : "/login");
}
