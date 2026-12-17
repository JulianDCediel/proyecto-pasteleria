import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Panel administrativo",
  description: "Punto de venta y administración del negocio",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
