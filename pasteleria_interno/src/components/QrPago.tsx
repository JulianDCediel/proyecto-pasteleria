"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * Código QR de Factus Pay para que el cliente lo escanee con su app del banco.
 * Si la pasarela entrega una imagen del QR, se muestra tal cual; si entrega el contenido, aquí se dibuja.
 */
export default function QrPago({ valor, tamano = 220 }: { valor: string; tamano?: number }) {
  const esImagen = /^data:image\//.test(valor) || /\.(png|svg|jpe?g)(\?|$)/i.test(valor);
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    if (esImagen) return;
    QRCode.toString(valor, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
      .then(setSvg)
      .catch(() => setSvg(null));
  }, [valor, esImagen]);

  return (
    <div className="mx-auto w-fit rounded-xl border border-borde bg-white p-3">
      {esImagen ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={valor} alt="Código QR de pago" width={tamano} height={tamano} />
      ) : svg ? (
        <div className="[&>svg]:h-full [&>svg]:w-full" style={{ width: tamano, height: tamano }} dangerouslySetInnerHTML={{ __html: svg }} aria-label="Código QR de pago" />
      ) : (
        <div style={{ width: tamano, height: tamano }} className="flex items-center justify-center text-xs text-tinta-suave">
          Generando QR…
        </div>
      )}
      <p className="mt-2 text-center text-xs text-tinta-suave">Escanea con la app de tu banco (Factus Pay)</p>
    </div>
  );
}
