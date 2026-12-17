import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import { puedeVer } from "@/lib/permisos";
import Catalogo from "@/components/catalogo/Catalogo";

// Catálogo: productos y presentaciones (precio, IVA, activo). Solo CEO/GERENTE editan.
export default function CatalogoPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login");
  if (!puedeVer(sesion.usuario.rol, "catalogo")) redirect("/panel");

  const puedeEditar = ["CEO", "GERENTE"].includes(sesion.usuario.rol);
  return <Catalogo puedeEditar={puedeEditar} />;
}
