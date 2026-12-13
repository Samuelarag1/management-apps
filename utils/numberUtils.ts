export function formatPrice(
  value: number | null | undefined,
  currency: string = "ARS"
): string {
  const normalizedValue = typeof value === "number" ? value : 0;

  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(normalizedValue);
}

/** 1.5 → "1,5 h"; null → "—" */
export function formatHours(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  const rounded = Math.round(value * 100) / 100;
  return `${rounded.toLocaleString("es-AR", { maximumFractionDigits: 2 })} h`;
}
