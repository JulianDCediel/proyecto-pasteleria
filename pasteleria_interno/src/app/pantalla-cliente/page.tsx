import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import { api } from "@/lib/gateway";
import PantallaCliente, { type MarcaPantalla } from "@/components/pos/PantallaCliente";

export const metadata = { title: "Pantalla del cliente" };

// Pantalla para el monitor que mira al cliente. Va fuera del layout del panel (sin menú) y se abre desde el POS.
export default async function PantallaClientePage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "pos")) redirect("/panel");

  // Usa la marca de la tienda (nombre, logo y color) que se configura en Personalizar tienda
  const cfg = await api<Partial<MarcaPantalla> & { etiqueta_portada?: string }>("/catalogo/configuracion").catch(
    () => ({} as Partial<MarcaPantalla> & { etiqueta_portada?: string }),
  );
  const marca: MarcaPantalla = {
    nombre: cfg.nombre || "Pastelería",
    emoji: cfg.emoji || "🍰",
    logo: cfg.logo || null,
    color_primario: cfg.color_primario || "#E84C7E",
    eslogan: cfg.etiqueta_portada || null,
  };
  return <PantallaCliente marca={marca} />;
}
