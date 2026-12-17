/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // El lint se corre aparte (npm run lint). Así el build no se cuelga esperando configuración interactiva.
  eslint: { ignoreDuringBuilds: true },
  // El gateway se consume desde el servidor de Next (BFF). URL interna configurable.
  env: {
    GATEWAY_URL: process.env.GATEWAY_URL || "http://localhost:8000",
  },
};

export default nextConfig;
