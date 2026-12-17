import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import TableroCocina from "@/components/cocina/TableroCocina";

// Cocina: el pastelero prioriza por fecha de entrega y marca en preparación / listo.
export default function CocinaPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "cocina")) redirect("/panel");

  // Pastelera, vendedor y administración pueden cambiar el estado de preparación.
  const puedeOperar = ["CEO", "GERENTE", "VENDEDOR", "PASTELERA"].includes(sesion.usuario.rol);
  return <TableroCocina puedeOperar={puedeOperar} />;
}
