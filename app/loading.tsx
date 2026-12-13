import { Loader2 } from "lucide-react";

/** Se muestra mientras Next.js carga una ruta nueva. */
export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="text-sm">Cargando...</span>
      </div>
    </div>
  );
}
