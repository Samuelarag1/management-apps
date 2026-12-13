export function getProjectStatusLabel(status: string | null | undefined) {
  switch (status) {
    case "activo":
      return "Activo";
    case "completo":
      return "Completo";
    case "descontinuado":
      return "Descontinuado";
    default:
      return "Sin estado";
  }
}

export function getProjectStatusClassName(status: string | null | undefined) {
  switch (status) {
    case "completo":
      return "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300";
    case "activo":
      return "border-primary/30 bg-primary/15 text-primary hover:bg-primary/20";
    case "descontinuado":
      return "border-red-500/30 bg-red-500/15 text-red-700 hover:bg-red-500/20 dark:text-red-300";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function getClientStatusClassName(status: string | null | undefined) {
  switch (status?.toLowerCase()) {
    case "activo":
      return "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300";
    case "inactivo":
      return "border-amber-500/30 bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300";
    default:
      return "bg-muted text-muted-foreground";
  }
}
