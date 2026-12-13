import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckSquare,
  CreditCard,
  Hammer,
  LayoutDashboard,
  Settings,
  Users,
  Wrench,
} from "lucide-react";

export interface NavigationItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface NavigationGroup {
  label: string;
  items: NavigationItem[];
}

export const navigationGroups: NavigationGroup[] = [
  {
    label: "Día a día",
    items: [
      { href: "/", label: "Hoy", icon: LayoutDashboard },
      { href: "/log", label: "Bitácora", icon: BookOpen },
      { href: "/tasks", label: "Tareas", icon: CheckSquare },
      { href: "/calendar", label: "Calendario", icon: CalendarDays },
    ],
  },
  {
    label: "Gestión",
    items: [
      { href: "/projects", label: "Proyectos", icon: Briefcase },
      { href: "/clients", label: "Clientes", icon: Users },
      { href: "/work", label: "Trabajos", icon: Hammer },
      { href: "/maintenance", label: "Mantenimientos", icon: Wrench },
      { href: "/invoices", label: "Facturación", icon: CreditCard },
    ],
  },
  {
    label: "Cuenta",
    items: [{ href: "/profile", label: "Configuración", icon: Settings }],
  },
];

export const primaryNavigation: NavigationItem[] = navigationGroups.flatMap(
  (group) => group.items
);

export const mobileNavigation: NavigationItem[] = [
  { href: "/", label: "Hoy", icon: LayoutDashboard },
  { href: "/log", label: "Bitácora", icon: BookOpen },
  { href: "/projects", label: "Proyectos", icon: Briefcase },
  { href: "/tasks", label: "Tareas", icon: CheckSquare },
  { href: "/clients", label: "Clientes", icon: Users },
];

export function isNavItemActive(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}
