import type { Metadata } from "next";
import "./globals.css";
import { ProveedorCarrito } from "@/lib/carrito";
import { obtenerConfiguracion, variablesCss } from "@/lib/marca";
import Encabezado from "@/components/Encabezado";
import PieDePagina from "@/components/PieDePagina";
import Asistente from "@/components/Asistente";

// La marca se lee en cada petición: un cambio en el panel interno se ve de inmediato en la tienda.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const cfg = await obtenerConfiguracion();
  return {
    title: cfg.nombre,
    description: cfg.descripcion,
    icons: cfg.logo ? { icon: cfg.logo } : undefined,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cfg = await obtenerConfiguracion();
  return (
    <html lang="es">
      <head>
        <style dangerouslySetInnerHTML={{ __html: variablesCss(cfg.color_primario) }} />
      </head>
      <body>
        <ProveedorCarrito>
          <div className="flex min-h-screen flex-col">
            <Encabezado config={cfg} />
            <main className="flex-1">{children}</main>
            <PieDePagina config={cfg} />
          </div>
          <Asistente nombreTienda={cfg.nombre} />
        </ProveedorCarrito>
      </body>
    </html>
  );
}
