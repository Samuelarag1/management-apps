import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface SpinnerProps {
  className?: string;
  label?: string;
}

/** Spinner inline. Con `label` muestra texto al lado (útil en estados de carga). */
export function Spinner({ className, label }: SpinnerProps) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-muted-foreground">
      <Loader2 className={cn("h-4 w-4 animate-spin text-primary", className)} />
      {label ? <span className="text-sm">{label}</span> : <span className="sr-only">Cargando</span>}
    </span>
  );
}

/** Bloque centrado para secciones que están cargando datos. */
export function LoadingBlock({ label = "Cargando...", className }: SpinnerProps) {
  return (
    <div className={cn("flex min-h-[120px] items-center justify-center", className)}>
      <Spinner label={label} className="h-5 w-5" />
    </div>
  );
}
