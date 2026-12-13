"use client";

import { AppShell } from "@/components/app-shell";
import { LogEntryForm } from "@/components/log/log-entry-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { getErrorMessage } from "@/lib/feedback";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  addDaysISO,
  daysFromToday,
  formatDate,
  formatRelative,
  MONTHS_LONG,
  nextRenewalDate,
  startOfMonthISO,
  startOfWeekISO,
  toISODate,
  todayISO,
} from "@/utils/dateUtils";
import { formatHours, formatPrice } from "@/utils/numberUtils";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarClock,
  CheckSquare,
  Clock,
  CreditCard,
  RefreshCw,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

// ─── Tipos ───────────────────────────────────────────────────────────────────

interface ActiveProject {
  id: string;
  name: string;
  client: string | null;
  nextStep: string | null;
  finishDate: string | null;
  lastActivity: string | null;
}

interface DashboardTask {
  id: string;
  title: string;
  due_date: string | null;
  priority: string;
  project: { id: string; name: string } | null;
}

interface TodayEntry {
  id: string;
  content: string;
  hours: number | null;
  project: { id: string; name: string } | null;
}

interface Deadline {
  key: string;
  date: string;
  label: string;
  detail: string;
  kind: "entrega" | "renovación" | "cobro" | "factura";
  href: string;
}

interface DashboardData {
  userName: string;
  weekHours: number;
  todayHours: number;
  monthIncome: number;
  monthMaintenance: number;
  monthWork: number;
  receivable: number;
  overdueInvoices: number;
  activeProjects: ActiveProject[];
  tasks: DashboardTask[];
  todayEntries: TodayEntry[];
  deadlines: Deadline[];
}

const STALE_DAYS = 7;

// ─── Carga de datos ──────────────────────────────────────────────────────────

async function loadDashboard(): Promise<DashboardData> {
  const supabase = createClient();
  const today = todayISO();
  const weekStart = startOfWeekISO();
  const monthStart = startOfMonthISO();
  const activitySince = addDaysISO(-90);

  const [
    { data: userData },
    projectsRes,
    logsRes,
    workRes,
    tasksRes,
    maintRes,
    invoicesRes,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("projects")
      .select("id, name, status, next_step, finish_date, domain, hosting, cloud_storage, cloud_storage_date, clients(alias, name)"),
    supabase
      .from("log_entries")
      .select("id, project_id, entry_date, content, hours, created_at, projects(id, name)")
      .gte("entry_date", activitySince)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("work_items")
      .select("project_id, work_date, amount, hours")
      .gte("work_date", activitySince),
    supabase
      .from("tasks")
      .select("id, title, due_date, priority, status, projects(id, name)")
      .neq("status", "completada")
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(200),
    supabase
      .from("maintenances")
      .select("id, name, amount, billing_day, clients(alias)")
      .eq("status", "activo"),
    supabase
      .from("invoices")
      .select("id, invoice_number, total, status, due_date, clients(alias)")
      .in("status", ["enviada", "vencida"]),
  ]);

  const firstError =
    projectsRes.error ?? logsRes.error ?? workRes.error ?? tasksRes.error ?? maintRes.error ?? invoicesRes.error;
  if (firstError) throw firstError;

  type RawProject = {
    id: string; name: string; status: string; next_step: string | null; finish_date: string | null;
    domain: string | null; hosting: string | null; cloud_storage: boolean; cloud_storage_date: string | null;
    clients: { alias: string; name: string } | null;
  };
  type RawLog = {
    id: string; project_id: string | null; entry_date: string; content: string; hours: number | null;
    projects: { id: string; name: string } | null;
  };
  type RawWork = { project_id: string | null; work_date: string; amount: number; hours: number | null };
  type RawTask = DashboardTask & { status: string; projects: { id: string; name: string } | null };
  type RawMaint = { id: string; name: string; amount: number; billing_day: number; clients: { alias: string } | null };
  type RawInvoice = {
    id: string; invoice_number: string | null; total: number; status: string; due_date: string | null;
    clients: { alias: string } | null;
  };

  const projects = (projectsRes.data ?? []) as unknown as RawProject[];
  const logs = (logsRes.data ?? []) as unknown as RawLog[];
  const work = (workRes.data ?? []) as RawWork[];
  const tasks = (tasksRes.data ?? []) as unknown as RawTask[];
  const maintenances = (maintRes.data ?? []) as unknown as RawMaint[];
  const invoices = (invoicesRes.data ?? []) as unknown as RawInvoice[];

  // Última actividad por proyecto (bitácora + trabajos)
  const lastActivity = new Map<string, string>();
  const bump = (projectId: string | null, date: string) => {
    if (!projectId) return;
    const current = lastActivity.get(projectId);
    if (!current || date > current) lastActivity.set(projectId, date);
  };
  logs.forEach((l) => bump(l.project_id, l.entry_date));
  work.forEach((w) => bump(w.project_id, w.work_date));

  const weekHours =
    logs.filter((l) => l.entry_date >= weekStart).reduce((s, l) => s + (l.hours ?? 0), 0) +
    work.filter((w) => w.work_date >= weekStart).reduce((s, w) => s + (w.hours ?? 0), 0);
  const todayLogs = logs.filter((l) => l.entry_date === today);
  const todayHours = todayLogs.reduce((s, l) => s + (l.hours ?? 0), 0);

  const monthMaintenance = maintenances.reduce((s, m) => s + (m.amount ?? 0), 0);
  const monthWork = work.filter((w) => w.work_date >= monthStart).reduce((s, w) => s + (w.amount ?? 0), 0);

  const receivable = invoices.reduce((s, i) => s + (i.total ?? 0), 0);
  const overdueInvoices = invoices.filter(
    (i) => i.status === "vencida" || (i.due_date !== null && i.due_date < today)
  ).length;

  // Proyectos activos: primero los que más tiempo llevan sin movimiento
  const activeProjects: ActiveProject[] = projects
    .filter((p) => p.status === "activo")
    .map((p) => ({
      id: p.id,
      name: p.name,
      client: p.clients?.alias || p.clients?.name || null,
      nextStep: p.next_step,
      finishDate: p.finish_date,
      lastActivity: lastActivity.get(p.id) ?? null,
    }))
    .sort((a, b) => (a.lastActivity ?? "").localeCompare(b.lastActivity ?? ""));

  // Vencimientos de los próximos 30 días (+ vencidos)
  const horizon = addDaysISO(30);
  const deadlines: Deadline[] = [];
  for (const p of projects) {
    const client = p.clients?.alias || p.clients?.name || "";
    if (p.status === "activo" && p.finish_date && p.finish_date <= horizon) {
      deadlines.push({
        key: `fin-${p.id}`, date: p.finish_date, label: `Entrega: ${p.name}`, detail: client,
        kind: "entrega", href: `/projects/${p.id}`,
      });
    }
    if (p.status === "descontinuado") continue;
    const renewals: Array<[string, string | null]> = [
      ["Dominio", p.domain],
      ["Hosting", p.hosting],
      ["Storage", p.cloud_storage ? p.cloud_storage_date : null],
    ];
    for (const [label, value] of renewals) {
      const next = nextRenewalDate(value);
      if (!next) continue;
      const iso = toISODate(next);
      if (iso <= horizon) {
        deadlines.push({
          key: `${label}-${p.id}`, date: iso, label: `${label}: ${p.name}`, detail: client,
          kind: "renovación", href: `/projects/${p.id}`,
        });
      }
    }
  }
  for (const m of maintenances) {
    const now = new Date();
    const billingDate = (monthOffset: number) => {
      const y = now.getFullYear();
      const mo = now.getMonth() + monthOffset;
      const lastDay = new Date(y, mo + 1, 0).getDate();
      return new Date(y, mo, Math.min(m.billing_day, lastDay));
    };
    let next = billingDate(0);
    if (toISODate(next) < today) next = billingDate(1);
    const iso = toISODate(next);
    if (iso <= addDaysISO(7)) {
      deadlines.push({
        key: `maint-${m.id}`, date: iso, label: `Cobrar: ${m.name}`,
        detail: `${m.clients?.alias ?? ""} · ${formatPrice(m.amount)}`.replace(/^ · /, ""),
        kind: "cobro", href: "/maintenance",
      });
    }
  }
  for (const i of invoices) {
    if (i.due_date && i.due_date <= horizon) {
      deadlines.push({
        key: `inv-${i.id}`, date: i.due_date, label: `Factura ${i.invoice_number ?? ""}`.trim(),
        detail: `${i.clients?.alias ?? ""} · ${formatPrice(i.total)}`.replace(/^ · /, ""),
        kind: "factura", href: "/invoices",
      });
    }
  }
  deadlines.sort((a, b) => a.date.localeCompare(b.date));

  const meta = userData.user?.user_metadata as { name?: string } | undefined;
  const userName = meta?.name?.split(" ")[0] ?? userData.user?.email?.split("@")[0] ?? "";

  return {
    userName,
    weekHours,
    todayHours,
    monthIncome: monthMaintenance + monthWork,
    monthMaintenance,
    monthWork,
    receivable,
    overdueInvoices,
    activeProjects,
    tasks: tasks.map((t) => ({
      id: t.id, title: t.title, due_date: t.due_date, priority: t.priority, project: t.projects,
    })),
    todayEntries: todayLogs.map((l) => ({ id: l.id, content: l.content, hours: l.hours, project: l.projects })),
    deadlines,
  };
}

// ─── Página ──────────────────────────────────────────────────────────────────

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

function todayLong() {
  const now = new Date();
  const weekday = now.toLocaleDateString("es-AR", { weekday: "long" });
  return `${weekday} ${now.getDate()} de ${MONTHS_LONG[now.getMonth()].toLowerCase()}`;
}

export default function HoyPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = useCallback(async (initial = false) => {
    if (!initial) setIsRefreshing(true);
    try {
      setData(await loadDashboard());
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudo cargar el resumen"));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh(true);
  }, [refresh]);

  const today = todayISO();
  const in7 = addDaysISO(7);
  const tasks = data?.tasks ?? [];
  const overdue = tasks.filter((t) => t.due_date && t.due_date < today);
  const dueToday = tasks.filter((t) => t.due_date === today);
  const upcoming = tasks.filter((t) => t.due_date && t.due_date > today && t.due_date <= in7);
  const focusTasks = [...overdue, ...dueToday, ...upcoming];
  const staleCount =
    data?.activeProjects.filter((p) => {
      const d = daysFromToday(p.lastActivity);
      return d === null || d < -STALE_DAYS;
    }).length ?? 0;

  return (
    <AppShell>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm capitalize text-muted-foreground">{todayLong()}</p>
          <h1 className="text-2xl font-bold tracking-tight">
            {greeting()}
            {data?.userName ? `, ${data.userName}` : ""}
          </h1>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => refresh()}
          loading={isRefreshing}
          disabled={isLoading}
          className="self-start text-muted-foreground sm:self-auto"
        >
          {!isRefreshing ? <RefreshCw /> : null}
          {isRefreshing ? "Actualizando..." : "Actualizar"}
        </Button>
      </div>

      {/* KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          icon={Clock}
          label="Horas esta semana"
          loading={isLoading}
          value={formatHours(data?.weekHours ?? 0)}
          hint={`${formatHours(data?.todayHours ?? 0)} hoy`}
        />
        <Kpi
          icon={Briefcase}
          label="Proyectos activos"
          loading={isLoading}
          value={String(data?.activeProjects.length ?? 0)}
          hint={staleCount > 0 ? `${staleCount} sin movimiento +${STALE_DAYS}d` : "Todos con movimiento"}
          tone={staleCount > 0 ? "warning" : undefined}
        />
        <Kpi
          icon={Wallet}
          label="Ingresos del mes"
          loading={isLoading}
          value={formatPrice(data?.monthIncome ?? 0)}
          hint={`${formatPrice(data?.monthMaintenance ?? 0)} mant. · ${formatPrice(data?.monthWork ?? 0)} trab.`}
        />
        <Kpi
          icon={CreditCard}
          label="Por cobrar"
          loading={isLoading}
          value={formatPrice(data?.receivable ?? 0)}
          hint={
            data && data.overdueInvoices > 0
              ? `${data.overdueInvoices} factura${data.overdueInvoices !== 1 ? "s" : ""} vencida${data.overdueInvoices !== 1 ? "s" : ""}`
              : "Facturas enviadas"
          }
          tone={data && data.overdueInvoices > 0 ? "danger" : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        {/* Registro de hoy */}
        <Card className="border-primary/30 lg:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-primary" />
              ¿Qué hiciste hoy?
            </CardTitle>
            <CardDescription>Una línea por avance. Queda en la bitácora y en el proyecto.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <LogEntryForm onCreated={() => refresh()} pending={isRefreshing} />
            {isLoading ? (
              <Spinner label="Cargando registros de hoy..." />
            ) : data && data.todayEntries.length > 0 ? (
              <div className="space-y-1 border-t pt-3">
                {data.todayEntries.map((e) => (
                  <div key={e.id} className="flex gap-2.5 text-sm">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <p className="min-w-0 flex-1">
                      {e.project ? (
                        <Link href={`/projects/${e.project.id}`} className="font-medium text-primary hover:underline">
                          {e.project.name}
                        </Link>
                      ) : (
                        <span className="font-medium text-muted-foreground">General</span>
                      )}
                      <span className="text-muted-foreground"> — </span>
                      {e.content}
                    </p>
                    {e.hours != null ? (
                      <span className="shrink-0 text-xs text-muted-foreground">{formatHours(e.hours)}</span>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="border-t pt-3 text-sm text-muted-foreground">Todavía no registraste nada hoy.</p>
            )}
          </CardContent>
        </Card>

        {/* Tareas */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-primary" />
                Tareas en foco
              </span>
              <Link href="/tasks" className="text-xs font-normal text-muted-foreground hover:text-foreground">
                Ver todas →
              </Link>
            </CardTitle>
            <CardDescription>Vencidas, de hoy y de los próximos 7 días.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListSkeleton rows={4} />
            ) : focusTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nada urgente. {tasks.length > 0 ? `Tenés ${tasks.length} tareas pendientes sin apuro.` : ""}
              </p>
            ) : (
              <TaskChecklist
                tasks={focusTasks}
                onCompleted={(id) =>
                  setData((prev) => (prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== id) } : prev))
                }
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        {/* Proyectos activos */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-primary" />
                Proyectos activos
              </span>
              <Link href="/projects" className="text-xs font-normal text-muted-foreground hover:text-foreground">
                Ver todos →
              </Link>
            </CardTitle>
            <CardDescription>Ordenados por los que más tiempo llevan sin movimiento.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListSkeleton rows={4} tall />
            ) : !data || data.activeProjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No hay proyectos activos.{" "}
                <Link href="/projects" className="text-primary underline">
                  Crear uno
                </Link>
              </p>
            ) : (
              <div className="divide-y">
                {data.activeProjects.map((p) => {
                  const days = daysFromToday(p.lastActivity);
                  const stale = days === null || days < -STALE_DAYS;
                  return (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="group -mx-2 flex items-start gap-3 rounded-md px-2 py-3 transition-colors hover:bg-accent/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-medium group-hover:text-primary">{p.name}</span>
                          {p.client ? <span className="text-xs text-muted-foreground">{p.client}</span> : null}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
                          {p.nextStep ? (
                            <>
                              <ArrowRight className="mr-1 inline h-3 w-3 text-primary" />
                              {p.nextStep}
                            </>
                          ) : (
                            <span className="italic">Sin próximo paso definido</span>
                          )}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 whitespace-nowrap text-xs",
                          stale ? "font-medium text-warning" : "text-muted-foreground"
                        )}
                      >
                        {stale ? <AlertTriangle className="mr-1 inline h-3 w-3" /> : null}
                        {p.lastActivity ? formatRelative(p.lastActivity) : "sin actividad"}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Vencimientos */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-4 w-4 text-primary" />
              Próximos vencimientos
            </CardTitle>
            <CardDescription>Entregas, renovaciones, cobros y facturas (30 días).</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListSkeleton rows={4} />
            ) : !data || data.deadlines.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nada vence en los próximos 30 días.</p>
            ) : (
              <ul className="space-y-1">
                {data.deadlines.slice(0, 10).map((d) => {
                  const diff = daysFromToday(d.date) ?? 0;
                  return (
                    <li key={d.key}>
                      <Link
                        href={d.href}
                        className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent/40"
                      >
                        <div
                          className={cn(
                            "flex w-11 shrink-0 flex-col items-center rounded-md border py-1 text-center leading-none",
                            diff < 0
                              ? "border-destructive/50 text-destructive"
                              : diff <= 3
                              ? "border-warning/50 text-warning"
                              : "text-muted-foreground"
                          )}
                        >
                          <span className="text-sm font-bold">{d.date.slice(8, 10)}</span>
                          <span className="text-[10px] uppercase">
                            {MONTHS_LONG[Number(d.date.slice(5, 7)) - 1].slice(0, 3)}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{d.label}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {d.detail ? `${d.detail} · ` : ""}
                            {formatRelative(d.date)}
                          </p>
                        </div>
                        <Badge variant="outline" className="shrink-0 text-[10px] font-normal capitalize">
                          {d.kind}
                        </Badge>
                      </Link>
                    </li>
                  );
                })}
                {data.deadlines.length > 10 ? (
                  <li className="pt-1 text-xs text-muted-foreground">
                    Y {data.deadlines.length - 10} más.{" "}
                    <Link href="/calendar" className="text-primary hover:underline">
                      Ver calendario
                    </Link>
                  </li>
                ) : null}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

// ─── Componentes ─────────────────────────────────────────────────────────────

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  loading,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint: string;
  loading: boolean;
  tone?: "warning" | "danger";
}) {
  return (
    <Card className={cn(tone === "warning" && "border-warning/40", tone === "danger" && "border-destructive/50")}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <Icon className="h-4 w-4 text-primary/70" />
        </div>
        {loading ? (
          <>
            <Skeleton className="mt-2 h-7 w-24" />
            <Skeleton className="mt-1.5 h-3 w-32" />
          </>
        ) : (
          <>
            <p className="mt-1 truncate text-2xl font-bold">{value}</p>
            <p
              className={cn(
                "mt-0.5 truncate text-xs",
                tone === "warning" ? "text-warning" : tone === "danger" ? "text-destructive" : "text-muted-foreground"
              )}
            >
              {hint}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ListSkeleton({ rows, tall = false }: { rows: number; tall?: boolean }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className={tall ? "h-12 w-full" : "h-9 w-full"} />
      ))}
    </div>
  );
}

function TaskChecklist({
  tasks,
  onCompleted,
}: {
  tasks: DashboardTask[];
  onCompleted: (id: string) => void;
}) {
  const [completing, setCompleting] = useState<string | null>(null);
  const today = todayISO();

  const complete = async (task: DashboardTask) => {
    setCompleting(task.id);
    const supabase = createClient();
    const { error } = await supabase.from("tasks").update({ status: "completada" }).eq("id", task.id);
    setCompleting(null);
    if (error) {
      toast.error(error.message || "No se pudo completar la tarea");
      return;
    }
    toast.success("Tarea completada");
    onCompleted(task.id);
  };

  return (
    <ul className="space-y-1">
      {tasks.slice(0, 8).map((task) => {
        const isOverdue = !!task.due_date && task.due_date < today;
        const isToday = task.due_date === today;
        return (
          <li key={task.id} className="flex items-start gap-2.5 py-1.5">
            {completing === task.id ? (
              <span className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            ) : (
              <Checkbox
                className="mt-0.5"
                checked={false}
                onCheckedChange={() => complete(task)}
                aria-label={`Completar ${task.title}`}
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug">{task.title}</p>
              <p className="text-xs text-muted-foreground">
                <span className={cn(isOverdue && "font-medium text-destructive", isToday && "font-medium text-warning")}>
                  {isOverdue ? `Vencida ${formatRelative(task.due_date)}` : isToday ? "Hoy" : formatDate(task.due_date)}
                </span>
                {task.project ? (
                  <>
                    {" · "}
                    <Link href={`/projects/${task.project.id}`} className="hover:text-primary hover:underline">
                      {task.project.name}
                    </Link>
                  </>
                ) : null}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
