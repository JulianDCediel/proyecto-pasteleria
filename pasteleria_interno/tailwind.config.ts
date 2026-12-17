import type { Config } from "tailwindcss";

// Paleta del panel interno: neutral y administrativa (azul + grises), independiente de la marca de la tienda.
// Así el mismo panel sirve para cualquier negocio; la marca solo se configura para la tienda web.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Color de acción principal (botones, enlaces activos)
        marca: { DEFAULT: "#2563EB", 700: "#1E40AF", 600: "#1D4ED8", 200: "#BFDBFE", 100: "#DBEAFE", 50: "#EFF6FF" },
        tinta: { DEFAULT: "#1F2937", suave: "#6B7280" },
        // Fondo general
        panel: "#F3F4F6",
        // Fondo suave para chips, celdas y estados hover
        crema: "#F1F5F9",
        borde: "#E5E7EB",
        ok: "#15803D",
        alerta: "#B45309",
        error: "#DC2626",
      },
      fontFamily: {
        // Fuentes del sistema: sin descargas en tiempo de build.
        sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
      boxShadow: {
        suave: "0 1px 3px rgba(15, 23, 42, 0.08), 0 4px 12px -6px rgba(15, 23, 42, 0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
