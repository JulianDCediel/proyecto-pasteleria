import type { Config } from "tailwindcss";

// Paleta de la tienda web. Los tonos de marca salen de variables CSS (canales RGB) que se calculan
// a partir del color elegido en el panel interno (ver src/lib/marca.ts). Así cada pastelería tiene su color.
const v = (nombre: string) => `rgb(var(--${nombre}) / <alpha-value>)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Color de marca (el nombre "rosa" se conserva para no tocar todos los componentes)
        rosa: { DEFAULT: v("marca"), 600: v("marca-600"), 700: v("marca-700"), 200: v("marca-200"), 100: v("marca-100"), 50: v("marca-50") },
        // Neutros
        tinta: { DEFAULT: "#3A2A30", suave: "#8A7680" },
        crema: v("crema"),
        panel: v("panel"),
        borde: v("borde"),
        ok: "#2E7D4F",
        alerta: "#B9770E",
      },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
      boxShadow: {
        suave: "0 4px 20px -8px rgb(var(--marca) / 0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
