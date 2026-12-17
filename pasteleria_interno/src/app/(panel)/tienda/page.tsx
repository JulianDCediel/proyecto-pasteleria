import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import PersonalizarTienda from "@/components/tienda/PersonalizarTienda";

// Personalización de la tienda web (nombre, logo, color, textos y contacto). Solo CEO/GERENTE.
export default function TiendaPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "tienda")) redirect("/panel");
  return <PersonalizarTienda urlTienda={process.env.TIENDA_URL || "http://localhost:3000"} />;
}
