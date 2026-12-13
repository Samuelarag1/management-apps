"use client";

import { AppShell, PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingBlock, Spinner } from "@/components/ui/spinner";
import { getErrorMessage } from "@/lib/feedback";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { formatDayLabel, MONTHS_LONG, toISODate, todayISO } from "@/utils/dateUtils";
import { formatHours, formatPrice } from "@/utils/numberUtils";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type EventKind = "tarea" | "entrega" | "renovación" | "cobro" | "factura";

interface CalendarEvent {
  key: string;
  date: string;
  kind: EventKind;
  title: string;
  detail?: string;
  href: string;
  done?: boolean;
}

const KIND_STYLES: Record<EventKind, { dot: string; chip: string; label: string }> = {
  tarea: { dot: "bg-sky-400", chip: "bg-sky-500/15 text-sky-700 dark:text-sky-300", label: "Tarea" },
  entrega: { dot: "bg-primary", chip: "bg-primary/15 text-primary", label: "Entrega" },
  renovación: { dot: "bg-amber-400", chip: "bg-amber-500/15 text-amber-700 dark:text-amber-300", label: "Renovación" },
  cobro: { dot: "bg-emerald-400", chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", label: "Cobro" },
  factura: { dot: "bg-rose-400", chip: "bg-rose-500/15 text-rose-700 dark:text-rose-300", label: "Factura" },
};

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

interface BaseData {
  tasks: Array<{ id: string; title: string; due_date: string; status: string; projects: { id: string; name: string } | null }>;
  projects: Array<{
    id: string; name: string; status: string; finish_date: string | null; domain: string | null;
    hosting: string | null; cloud_storage: boolean; cloud_storage_date: string | null;
  }>;
  maintenances: Array<{ id: string; name: string; amount: number; billing_day: number; start_date: string }>;
  invoices: Array<{ id: string; invoice_number: string | null; total: number; status: string; due_date: string }>;
}

export default function CalendarioPage() {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selected, setSelected] = useState<string>(todayISO());
  const [base, setBase] = useState<BaseData | null>(null);
  const [hoursByDay, setHoursByDay] = useState<Map<string, number>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMonth, setIsLoadingMonth] = useState(true);

  // Datos que no dependen del mes
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        const [tasksRes, projectsRes, maintRes, invoicesRes] = await Promise.all([
          supabase.from("tasks").select("id, title, due_date, status, projects(id, name)").not("due_date", "is", null),
          supabase
            .from("projects")
            .select("id, name, status, finish_date, domain, hosting, cloud_storage, cloud_storage_date"),
          supabase.from("maintenances").select("id, name, amount, billing_day, start_date").eq("status", "activo"),
          supabase
            .from("invoices")
            .select("id, invoice_number, total, status, due_date")
            .neq("status", "pagada")
            .not("due_date", "is", null),
        ]);
        const err = tasksRes.error ?? projectsRes.error ?? maintRes.error ?? invoicesRes.error;
        if (err) throw err;
        if (cancelled) return;
        setBase({
          tasks: (tasksRes.data ?? []) as unknown as BaseData["tasks"],
          projects: (projectsRes.data ?? []) as BaseData["projects"],
          maintenances: (maintRes.data ?? []) as BaseData["maintenances"],
          invoices: (invoicesRes.data ?? []) as BaseData["invoices"],
        });
      } catch (error) {
        if (!cancelled) toast.error(getErrorMessage(error, "No se pudo cargar el calendario"));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Horas registradas en el mes visible
  useEffect(() => {
    let cancelled = false;
    setIsLoadingMonth(true);
    const from = toISODate(new Date(cursor.year, cursor.month, 1));
    const to = toISODate(new Date(cursor.year, cursor.month + 1, 0));
    const supabase = createClient();
    Promise.all([
      supabase.from("log_entries").select("entry_date, hours").gte("entry_date", from).lte("entry_date", to),
      supabase.from("work_items").select("work_date, hours").gte("work_date", from).lte("work_date", to),
    ]).then(([logs, work]) => {
      if (cancelled) return;
      const map = new Map<string, number>();
      for (const l of (logs.data ?? []) as Array<{ entry_date: string; hours: number | null }>) {
        map.set(l.entry_date, (map.get(l.entry_date) ?? 0) + (l.hours ?? 0));
      }
      for (const w of (work.data ?? []) as Array<{ work_date: string; hours: number | null }>) {
        map.set(w.work_date, (map.get(w.work_date) ?? 0) + (w.hours ?? 0));
      }
      setHoursByDay(map);
      setIsLoadingMonth(false);
    });
    return () => {
      cancelled = true;
    };
  }, [cursor]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    if (!base) return map;
    const add = (event: CalendarEvent) => {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    };
    const { year, month } = cursor;
    const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
    const lastDay = new Date(year, month + 1, 0).getDate();

    for (const t of base.tasks) {
      if (!t.due_date.startsWith(monthPrefix)) continue;
      add({
        key: `t-${t.id}`, date: t.due_date, kind: "tarea", title: t.title,
        detail: t.projects?.name, href: t.projects ? `/projects/${t.projects.id}` : "/tasks",
        done: t.status === "completada",
      });
    }
    for (const p of base.projects) {
      if (p.finish_date?.startsWith(monthPrefix) && p.status !== "descontinuado") {
        add({
          key: `f-${p.id}`, date: p.finish_date, kind: "entrega", title: `Entrega: ${p.name}`,
          href: `/projects/${p.id}`, done: p.status === "completo",
        });
      }
      if (p.status === "descontinuado") continue;
      const renewals: Array<[string, string | null]> = [
        ["Dominio", p.domain],
        ["Hosting", p.hosting],
        ["Storage", p.cloud_storage ? p.cloud_storage_date : null],
      ];
      for (const [label, value] of renewals) {
        if (!value) continue;
        // Renovación anual: misma fecha en años posteriores al registro
        const [y, m, d] = value.split("-").map(Number);
        if (m - 1 !== month || year <= y) continue;
        const day = Math.min(d, lastDay);
        add({
          key: `${label}-${p.id}`, date: `${monthPrefix}-${String(day).padStart(2, "0")}`,
          kind: "renovación", title: `${label}: ${p.name}`, href: `/projects/${p.id}`,
        });
      }
    }
    for (const m of base.maintenances) {
      const day = Math.min(m.billing_day, lastDay);
      const date = `${monthPrefix}-${String(day).padStart(2, "0")}`;
      if (date < m.start_date) continue;
      add({
        key: `m-${m.id}`, date, kind: "cobro", title: `Cobrar: ${m.name}`,
        detail: formatPrice(m.amount), href: "/maintenance",
      });
    }
    for (const i of base.invoices) {
      if (!i.due_date.startsWith(monthPrefix)) continue;
      add({
        key: `i-${i.id}`, date: i.due_date, kind: "factura",
        title: `Vence factura ${i.invoice_number ?? ""}`.trim(), detail: formatPrice(i.total), href: "/invoices",
      });
    }
    return map;
  }, [base, cursor]);

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const offset = (first.getDay() + 6) % 7; // lunes = 0
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const total = Math.ceil((offset + daysInMonth) / 7) * 7;
    return Array.from({ length: total }, (_, i) => {
      const day = i - offset + 1;
      if (day < 1 || day > daysInMonth) return null;
      return toISODate(new Date(cursor.year, cursor.month, day));
    });
  }, [cursor]);

  const moveMonth = (delta: number) => {
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const goToday = () => {
    const now = new Date();
    setCursor({ year: now.getFullYear(), month: now.getMonth() });
    setSelected(todayISO());
  };

  const today = todayISO();
  const selectedEvents = eventsByDay.get(selected) ?? [];
  const selectedHours = hoursByDay.get(selected) ?? 0;
  const monthHours = Array.from(hoursByDay.values()).reduce((s, h) => s + h, 0);

  return (
    <AppShell>
      <PageHeader
        title="Calendario"
        description="Entregas, tareas, renovaciones, cobros y horas trabajadas."
        actions={
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => moveMonth(-1)}>
              <ChevronLeft />
              <span className="sr-only">Mes anterior</span>
            </Button>
            <div className="w-36 text-center text-sm font-semibold">
              {MONTHS_LONG[cursor.month]} {cursor.year}
            </div>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => moveMonth(1)}>
              <ChevronRight />
              <span className="sr-only">Mes siguiente</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={goToday} className="ml-1">
              Hoy
            </Button>
          </div>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(Object.keys(KIND_STYLES) as EventKind[]).map((kind) => (
          <span key={kind} className="inline-flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", KIND_STYLES[kind].dot)} />
            {KIND_STYLES[kind].label}
          </span>
        ))}
        <span className="ml-auto inline-flex items-center gap-1.5">
          {isLoadingMonth ? <Spinner className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
          {formatHours(monthHours)} este mes
        </span>
      </div>

      <div className="mt-3 grid gap-6 lg:grid-cols-[1fr_300px]">
        <Card className="overflow-hidden">
          {isLoading ? (
            <LoadingBlock label="Cargando calendario..." className="min-h-[420px]" />
          ) : (
            <div>
              <div className="grid grid-cols-7 border-b bg-muted/30">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="py-2 text-center text-xs font-medium text-muted-foreground">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {cells.map((date, index) => {
                  if (!date) {
                    return <div key={`empty-${index}`} className="min-h-[56px] border-b border-r bg-muted/10 sm:min-h-[96px]" />;
                  }
                  const events = eventsByDay.get(date) ?? [];
                  const hours = hoursByDay.get(date) ?? 0;
                  const isToday = date === today;
                  const isSelected = date === selected;
                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setSelected(date)}
                      className={cn(
                        "relative flex min-h-[56px] flex-col items-stretch gap-1 border-b border-r p-1 text-left transition-colors hover:bg-accent/40 sm:min-h-[96px] sm:p-1.5",
                        isSelected && "bg-primary/10 ring-1 ring-inset ring-primary/60"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            "flex h-6 w-6 items-center justify-center rounded-full text-xs",
                            isToday ? "bg-primary font-bold text-primary-foreground" : "text-muted-foreground"
                          )}
                        >
                          {Number(date.slice(8))}
                        </span>
                        {hours > 0 ? (
                          <span className="hidden text-[10px] font-medium text-primary sm:inline">
                            {formatHours(hours)}
                          </span>
                        ) : null}
                      </div>
                      {/* Desktop: chips con texto */}
                      <div className="hidden space-y-0.5 sm:block">
                        {events.slice(0, 3).map((e) => (
                          <div
                            key={e.key}
                            className={cn(
                              "truncate rounded px-1 py-0.5 text-[10px] leading-tight",
                              KIND_STYLES[e.kind].chip,
                              e.done && "line-through opacity-60"
                            )}
                          >
                            {e.title}
                          </div>
                        ))}
                        {events.length > 3 ? (
                          <div className="px-1 text-[10px] text-muted-foreground">+{events.length - 3} más</div>
                        ) : null}
                      </div>
                      {/* Móvil: puntos */}
                      <div className="flex flex-wrap gap-0.5 sm:hidden">
                        {events.slice(0, 4).map((e) => (
                          <span key={e.key} className={cn("h-1.5 w-1.5 rounded-full", KIND_STYLES[e.kind].dot)} />
                        ))}
                        {hours > 0 ? <span className="h-1.5 w-1.5 rounded-full bg-primary/50" /> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        <Card className="lg:sticky lg:top-20 lg:self-start">
          <CardHeader className="pb-3">
            <CardTitle className="text-base capitalize">{formatDayLabel(selected)}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {selected.split("-").reverse().join("/")}
              {selectedHours > 0 ? ` · ${formatHours(selectedHours)} registradas` : ""}
            </p>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <Spinner label="Cargando..." />
            ) : selectedEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin eventos este día.</p>
            ) : (
              selectedEvents.map((e) => (
                <Link
                  key={e.key}
                  href={e.href}
                  className="flex items-start gap-2.5 rounded-md p-2 transition-colors hover:bg-accent/40"
                >
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", KIND_STYLES[e.kind].dot)} />
                  <div className="min-w-0">
                    <p className={cn("text-sm", e.done && "text-muted-foreground line-through")}>{e.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {KIND_STYLES[e.kind].label}
                      {e.detail ? ` · ${e.detail}` : ""}
                    </p>
                  </div>
                </Link>
              ))
            )}
            {selectedHours > 0 || selected <= today ? (
              <Link href="/log" className="block pt-2 text-xs text-primary hover:underline">
                Ver bitácora →
              </Link>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
