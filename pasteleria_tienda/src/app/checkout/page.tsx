import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import Checkout from "@/components/Checkout";
import { obtenerConfiguracion } from "@/lib/marca";

// Checkout: exige sesión de cliente. Si no hay, manda a login y vuelve aquí.
export default async function CheckoutPage() {
  const sesion = leerSesion();
  if (!sesion) redirect("/login?volver=/checkout");
  const cfg = await obtenerConfiguracion();
  return <Checkout domicilio={cfg.domicilio_habilitado} notaDomicilio={cfg.domicilio_nota} />;
}
