import { notFound } from "next/navigation";
import { apiPublico } from "@/lib/gateway";
import type { Producto } from "@/lib/tipos";
import DetalleProducto from "@/components/DetalleProducto";
import type { Resena, ResumenResenas } from "@/components/Resenas";

const SIN_RESENAS: ResumenResenas = { promedio: 0, total: 0, distribucion: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 } };

// Detalle de producto (server component): datos públicos del catálogo + reseñas y su resumen.
export default async function ProductoPage({ params }: { params: { id: string } }) {
  let producto: Producto;
  try {
    producto = await apiPublico<Producto>(`/catalogo/productos/${params.id}`);
  } catch {
    notFound();
  }
  const [resenas, resumen] = await Promise.all([
    apiPublico<Resena[]>(`/catalogo/productos/${params.id}/resenas?limit=10`).catch(() => [] as Resena[]),
    apiPublico<ResumenResenas>(`/catalogo/productos/${params.id}/resenas/resumen`).catch(() => SIN_RESENAS),
  ]);
  return <DetalleProducto producto={producto} resenas={resenas} resumen={resumen} />;
}
