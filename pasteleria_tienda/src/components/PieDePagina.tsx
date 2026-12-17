import Link from "next/link";
import type { ConfigTienda } from "@/lib/tipos";
import Logo from "./Logo";

/** Convierte "@usuario" o "usuario" en un enlace completo de la red social. */
function enlaceRed(valor: string, base: string): string {
  if (/^https?:\/\//i.test(valor)) return valor;
  return `${base}${valor.replace(/^@/, "")}`;
}

export default function PieDePagina({ config }: { config: ConfigTienda }) {
  const whatsappNumero = config.whatsapp?.replace(/\D/g, "");
  const hayContacto =
    config.telefono || config.whatsapp || config.email || config.direccion || config.instagram || config.facebook;

  return (
    <footer className="mt-12 border-t border-borde bg-panel">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className={`grid gap-6 ${hayContacto ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          <div>
            <p className="flex items-center gap-2 text-lg font-bold text-rosa">
              <Logo config={config} /> {config.nombre}
            </p>
            <p className="mt-2 text-sm text-tinta-suave">{config.descripcion}</p>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-tinta">Explorar</p>
            <ul className="space-y-1 text-sm text-tinta-suave">
              <li><Link href="/" className="hover:text-rosa">Catálogo</Link></li>
              <li><Link href="/mis-pedidos" className="hover:text-rosa">Mis pedidos</Link></li>
              <li><Link href="/mi-cuenta" className="hover:text-rosa">Mi cuenta</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-tinta">¿Cómo funciona?</p>
            <p className="text-sm text-tinta-suave">
              Elige tus postres, inicia sesión, escoge la sucursal y el día de entrega, y paga en línea.
              ¡Recoges tu pedido fresco el día que elijas!
            </p>
          </div>
          {hayContacto && (
            <div>
              <p className="mb-2 text-sm font-semibold text-tinta">Contáctanos</p>
              <ul className="space-y-1 text-sm text-tinta-suave">
                {config.direccion && <li>📍 {config.direccion}</li>}
                {config.telefono && <li>📞 {config.telefono}</li>}
                {config.whatsapp && whatsappNumero && (
                  <li>
                    <a href={`https://wa.me/${whatsappNumero}`} target="_blank" rel="noopener noreferrer" className="hover:text-rosa">
                      💬 WhatsApp {config.whatsapp}
                    </a>
                  </li>
                )}
                {config.email && <li>✉️ {config.email}</li>}
                {config.instagram && (
                  <li>
                    <a href={enlaceRed(config.instagram, "https://instagram.com/")} target="_blank" rel="noopener noreferrer" className="hover:text-rosa">
                      📷 Instagram
                    </a>
                  </li>
                )}
                {config.facebook && (
                  <li>
                    <a href={enlaceRed(config.facebook, "https://facebook.com/")} target="_blank" rel="noopener noreferrer" className="hover:text-rosa">
                      👍 Facebook
                    </a>
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
        <div className="separador-rosa my-6" />
        <p className="text-center text-xs text-tinta-suave">
          © {new Date().getFullYear()} {config.nombre}
          {config.mensaje_pie ? ` · ${config.mensaje_pie}` : ""}
        </p>
      </div>
    </footer>
  );
}
