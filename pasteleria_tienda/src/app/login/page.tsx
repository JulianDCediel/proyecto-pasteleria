import { Suspense } from "react";
import Autenticacion from "@/components/Autenticacion";

export default function LoginPage() {
  return (
    <Suspense>
      <Autenticacion modoInicial="entrar" />
    </Suspense>
  );
}
