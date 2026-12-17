import Link from "next/link";
import { leerSesion } from "@/lib/sesion";
import { modulosDeRol } from "@/lib/permisos";

// Icono por módulo (decorativo).
const ICONO: Record<string, string> = {
  pos: "🛒",
  pedidos: "🧾",
  cocina: "🔥",
  produccion: "📋",
  caja: "💵",
  clientes: "🤝",
  catalogo: "🏷️",
  inventario: "📦",
  reportes: "📊",
  finanzas: "💰",
  rrhh: "🧑‍💼",
  nomina: "🗂️",
  usuarios: "👥",
  tienda: "🛍️",
  vitrina: "🧊",
};

// Panel de inicio para administración (CEO/GERENTE). Atajos a los módulos del rol.
export default function PanelInicio() {
  const sesion = leerSesion()!;
  const modulos = modulosDeRol(sesion.usuario.rol).filter((m) => m.ruta !== "/panel");

  return (
    <div className="p-6">
      <div className="aparecer">
        <h1 className="text-2xl font-bold">
          Hola, <span className="text-marca">{sesion.usuario.nombre || "bienvenido"}</span> 👋
        </h1>
        <p className="mt-1 text-sm text-tinta-suave">¿Qué quieres hacer hoy?</p>
        <div className="separador mt-3 w-24" />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {modulos.map((m) => (
          <Link
            key={m.modulo}
            href={m.ruta}
            className="tarjeta flex items-center gap-3 p-5 transition hover:-translate-y-0.5 hover:border-marca-200 hover:shadow-suave"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-xl">
              {ICONO[m.modulo] || "•"}
            </span>
            <span className="text-base font-semibold">{m.titulo}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
