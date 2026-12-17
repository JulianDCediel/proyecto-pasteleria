import { NextResponse } from "next/server";
import { api, ErrorApi } from "@/lib/gateway";

interface PresentacionCat {
  id: number;
  nombre_presentacion: string;
  precio: number;
}
interface ProductoCat {
  _id?: number;
  id?: number;
  nombre: string;
  descripcion?: string | null;
  categoria?: string | null;
  imagenes?: string[];
  presentaciones?: PresentacionCat[];
}

// Catálogo para el POS: productos activos del catálogo público (lectura rápida desde Mongo).
export async function GET() {
  try {
    // Trae bastantes de una vez; el POS filtra en el cliente mientras el catálogo sea pequeño.
    const data = await api<{ items: ProductoCat[] }>("/catalogo/productos", {
      query: { limit: 100, orden: "nombre" },
    });
    const productos = (data.items || []).map((p) => ({
      id: p._id ?? p.id,
      nombre: p.nombre,
      descripcion: p.descripcion || null,
      categoria: p.categoria || null,
      imagen: p.imagenes?.[0] || null,
      imagenes: p.imagenes || [],
      presentaciones: (p.presentaciones || []).map((pr) => ({
        id: pr.id,
        nombre: pr.nombre_presentacion,
        precio: pr.precio,
      })),
    }));
    const categorias = Array.from(new Set(productos.map((p) => p.categoria).filter(Boolean))) as string[];
    return NextResponse.json({ productos, categorias });
  } catch (e) {
    const err = e as ErrorApi;
    return NextResponse.json({ error: err.detalle }, { status: err.status || 502 });
  }
}
