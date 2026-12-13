import {
  addYears,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
} from "date-fns";

type DateValue = string | Date | null | undefined;

function parseDate(value: DateValue) {
  if (!value) return null;
  const date = value instanceof Date ? value : parseISO(value);
  return isValid(date) ? date : null;
}

// Finds the next annual renewal date that is still in the future.
// Handles stored dates that are already past (e.g. original registration year).
export function daysUntilNextYear(value: DateValue): number | null {
  const date = parseDate(value);
  if (!date) return null;

  const today = new Date();
  let renewal = addYears(date, 1);
  while (renewal < today) {
    renewal = addYears(renewal, 1);
  }
  return differenceInCalendarDays(renewal, today);
}

export function nextRenewalDate(value: DateValue): Date | null {
  const date = parseDate(value);
  if (!date) return null;

  const today = new Date();
  let renewal = addYears(date, 1);
  while (renewal < today) {
    renewal = addYears(renewal, 1);
  }
  return renewal;
}

export function formatDate(value: DateValue, fallback = "Sin fecha") {
  const date = parseDate(value);
  if (!date) return fallback;
  return format(date, "dd/MM/yyyy");
}

/** Fecha local en formato YYYY-MM-DD (no UTC: evita "mañana" después de las 21h en AR). */
export function toISODate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function addDaysISO(days: number, from: Date = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Lunes de la semana actual (YYYY-MM-DD). */
export function startOfWeekISO(from: Date = new Date()): string {
  const d = new Date(from);
  const day = (d.getDay() + 6) % 7; // 0 = lunes
  d.setDate(d.getDate() - day);
  return toISODate(d);
}

export function startOfMonthISO(from: Date = new Date()): string {
  return toISODate(new Date(from.getFullYear(), from.getMonth(), 1));
}

/** Días entre hoy y una fecha (positivo = futuro, negativo = pasado). */
export function daysFromToday(value: DateValue): number | null {
  const date = parseDate(value);
  if (!date) return null;
  return differenceInCalendarDays(date, new Date());
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const MONTHS_LONG = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

/** "Hoy", "Ayer", "lunes 8 dic" */
export function formatDayLabel(value: DateValue): string {
  const date = parseDate(value);
  if (!date) return "Sin fecha";
  const diff = differenceInCalendarDays(date, new Date());
  if (diff === 0) return "Hoy";
  if (diff === -1) return "Ayer";
  if (diff === 1) return "Mañana";
  const label = `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return date.getFullYear() === new Date().getFullYear() ? label : `${label} ${date.getFullYear()}`;
}

/** "hoy", "ayer", "hace 5 días", "en 3 días" */
export function formatRelative(value: DateValue): string {
  const diff = daysFromToday(value);
  if (diff === null) return "nunca";
  if (diff === 0) return "hoy";
  if (diff === -1) return "ayer";
  if (diff === 1) return "mañana";
  return diff < 0 ? `hace ${-diff} días` : `en ${diff} días`;
}

