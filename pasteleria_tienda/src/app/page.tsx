import Catalogo from "@/components/Catalogo";
import { obtenerConfiguracion } from "@/lib/marca";

export default async function Inicio() {
  const cfg = await obtenerConfiguracion();
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-rosa-100 via-rosa-50 to-crema">
        {/* Emojis decorativos de fondo */}
        <span className="pointer-events-none absolute left-6 top-8 text-4xl opacity-20 sm:text-5xl">🧁</span>
        <span className="pointer-events-none absolute right-8 top-16 text-5xl opacity-20 sm:text-6xl">🍰</span>
        <span className="pointer-events-none absolute bottom-6 left-1/4 text-3xl opacity-20 sm:text-4xl">🍓</span>
        <span className="pointer-events-none absolute bottom-10 right-1/4 text-3xl opacity-20 sm:text-4xl">🎂</span>

        <div className="relative mx-auto max-w-6xl px-4 py-16 text-center aparecer">
          <span className="inline-block rounded-full bg-white/70 px-4 py-1 text-sm font-semibold text-rosa-600 shadow-suave">
            {cfg.etiqueta_portada}
          </span>
          <h1 className="mt-4 text-3xl font-bold leading-tight text-tinta sm:text-5xl">
            {cfg.titulo_portada} <span className="text-rosa">{cfg.nombre_corto}</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-tinta-suave">
            {cfg.subtitulo_portada}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2 text-sm">
            <span className="rounded-full bg-white px-3 py-1.5 font-medium text-tinta shadow-suave">🎂 Hecho por encargo</span>
            <span className="rounded-full bg-white px-3 py-1.5 font-medium text-tinta shadow-suave">🏬 Recoge en tienda</span>
            <span className="rounded-full bg-white px-3 py-1.5 font-medium text-tinta shadow-suave">⭐ Suma puntos</span>
          </div>
        </div>
        {/* Borde ondulado inferior */}
        <svg className="block h-6 w-full text-crema sm:h-10" viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden>
          <path d="M0,40 C300,0 900,0 1200,40 L1200,40 L0,40 Z" fill="currentColor" />
        </svg>
      </section>

      {/* Cómo funciona */}
      <section className="mx-auto max-w-6xl px-4 pt-8">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { emoji: "🧁", titulo: "Elige tus postres", texto: "Explora el catálogo y arma tu pedido." },
            { emoji: "📅", titulo: "Escoge el día", texto: "Sucursal y fecha de entrega a tu medida." },
            { emoji: "🎉", titulo: "Recoge y disfruta", texto: "Paga en línea y pasa por tu pedido fresco." },
          ].map((p) => (
            <div key={p.titulo} className="tarjeta flex items-center gap-3 p-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rosa-50 text-2xl">{p.emoji}</span>
              <div>
                <p className="font-semibold">{p.titulo}</p>
                <p className="text-sm text-tinta-suave">{p.texto}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <Catalogo />
    </>
  );
}
