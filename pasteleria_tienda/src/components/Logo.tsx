import type { ConfigTienda } from "@/lib/tipos";

/** Logo de la tienda: la imagen subida en el panel o, si no hay, el emoji elegido. */
export default function Logo({ config, tamano = "md" }: { config: ConfigTienda; tamano?: "md" | "lg" }) {
  const clase = tamano === "lg" ? "h-10 w-10 text-3xl" : "h-8 w-8 text-2xl";
  if (config.logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={config.logo} alt={config.nombre} className={`${clase} rounded-lg object-contain`} />;
  }
  return <span className={`${clase} flex items-center justify-center`}>{config.emoji || "🍰"}</span>;
}
