"use client";

import { useState } from "react";

export default function BotonSalir() {
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    setSaliendo(true);
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    // Carga completa para que el encabezado (que lee la sesión al montar) refleje el cierre.
    window.location.assign("/");
  }

  return (
    <button onClick={salir} disabled={saliendo} className="btn-plano w-full text-rosa-600">
      {saliendo ? "Saliendo…" : "Cerrar sesión"}
    </button>
  );
}
