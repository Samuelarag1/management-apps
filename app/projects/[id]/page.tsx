"use client";

import { AppShell } from "@/components/app-shell";
import { useConfirm } from "@/components/confirm-dialog";
import { LOG_ENTRY_SELECT, LogEntryForm } from "@/components/log/log-entry-form";
import { LogEntryItem } from "@/components/log/log-entry-item";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { LoadingBlock } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage, runWithFeedback } from "@/lib/feedback";
import { deleteLogEntry } from "@/lib/log-actions";
import { getProjectStatusClassName, getProjectStatusLabel } from "@/lib/status";
import { createClient } from "@/lib/supabase/client";
import type {
  InvoiceStatus,
  LogEntryRecord,
  ProjectRecord,
  TaskRecord,
  TaskStatus,
  WorkItemStatus,
} from "@/types/entities";
import {
  daysFromToday,
  formatDate,
  formatDayLabel,
  formatRelative,
  nextRenewalDate,
} from "@/utils/dateUtils";
import { formatHours, formatPrice } from "@/utils/numberUtils";
import {
  ArrowLeft,
  Check,
  Clock,
  FileText,
  Hammer,
  Pencil,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EditProject } from "../components/editProject";

interface ProjectWorkItem {
  id: string;
  title: string;
  amount: number;
  hours: number | null;
  work_date: string;
  status: WorkItemStatus;
}

interface ProjectInvoice {
  id: string;
  invoice_number: string | null;
  status: InvoiceStatus;
  issue_date: string;
  due_date: string | null;
  total: number;
}

type ProjectTask = Pick<TaskRecord, "id" | "title" | "status" | "priority" | "due_date">;

type TimelineItem =
  | { kind: "log"; date: string; sortKey: string; entry: LogEntryRecord }
  | { kind: "work"; date: string; sortKey: string; item: ProjectWorkItem }
  | { kind: "invoice"; date: string; sortKey: string; invoice: ProjectInvoice };

const INVOICE_LABELS: Record<InvoiceStatus, string> = {
  borrador: "Borrador",
  enviada: "Enviada",
  pagada: "Pagada",
  vencida: "Vencida",
};

const WORK_LABELS: Record<WorkItemStatus, string> = {
  pendiente: "Pendiente",
  en_progreso: "En progreso",
  completado: "Completado",
  facturado: "Facturado",
};

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();

  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [logEntries, setLogEntries] = useState<LogEntryRecord[]>([]);
  const [workItems, setWorkItems] = useState<ProjectWorkItem[]>([]);
  const [invoices, setInvoices] = useState<ProjectInvoice[]>([]);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        const [projectRes, logRes, workRes, invoiceRes, taskRes] = await Promise.all([
          supabase.from("projects").select("*, clients(id, name, alias)").eq("id", projectId).maybeSingle(),
          supabase
            .from("log_entries")
            .select(LOG_ENTRY_SELECT)
            .eq("project_id", projectId)
            .order("entry_date", { ascending: false })
            .order("created_at", { ascending: false }),
          supabase
            .from("work_items")
            .select("id, title, amount, hours, work_date, status")
            .eq("project_id", projectId)
            .order("work_date", { ascending: false }),
          supabase
            .from("invoices")
            .select("id, invoice_number, status, issue_date, due_date, total")
            .eq("project_id", projectId)
            .order("issue_date", { ascending: false }),
          supabase
            .from("tasks")
            .select("id, title, status, priority, due_date")
            .eq("project_id", projectId)
            .order("due_date", { ascending: true, nullsFirst: false }),
        ]);

        const firstError =
          projectRes.error ?? logRes.error ?? workRes.error ?? invoiceRes.error ?? taskRes.error;
        if (firstError) throw firstError;
        if (cancelled) return;

        if (!projectRes.data) {
          setNotFound(true);
          return;
        }
        type RawProject = Omit<ProjectRecord, "client" | "status"> & {
          status: string;
          clients: { id: string; name: string; alias: string } | null;
        };
        const raw = projectRes.data as unknown as RawProject;
        setProject({
          ...raw,
          status: raw.status as ProjectRecord["status"],
          client: raw.clients,
        });
        setLogEntries((logRes.data ?? []) as unknown as LogEntryRecord[]);
        setWorkItems((workRes.data ?? []) as ProjectWorkItem[]);
        setInvoices((invoiceRes.data ?? []) as ProjectInvoice[]);
        setTasks((taskRes.data ?? []) as ProjectTask[]);
      } catch (error) {
        if (!cancelled) toast.error(getErrorMessage(error, "No se pudo cargar el proyecto"));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const timeline = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [
      ...logEntries.map((entry) => ({
        kind: "log" as const,
        date: entry.entry_date,
        sortKey: `${entry.entry_date}|${entry.created_at}`,
        entry,
      })),
      ...workItems.map((item) => ({
        kind: "work" as const,
        date: item.work_date,
        sortKey: `${item.work_date}|`,
        item,
      })),
      ...invoices.map((invoice) => ({
        kind: "invoice" as const,
        date: invoice.issue_date,
        sortKey: `${invoice.issue_date}|`,
        invoice,
      })),
    ];
    return items.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [logEntries, workItems, invoices]);

  const timelineGroups = useMemo(() => {
    const map = new Map<string, TimelineItem[]>();
    for (const item of timeline) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return Array.from(map.entries());
  }, [timeline]);

  if (isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Cargando proyecto..." className="min-h-[50vh]" />
      </AppShell>
    );
  }

  if (notFound || !project) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
          <p className="text-lg font-semibold">Proyecto no encontrado</p>
          <p className="text-sm text-muted-foreground">Puede que se haya eliminado.</p>
          <Button asChild variant="outline">
            <Link href="/projects">
              <ArrowLeft /> Volver a proyectos
            </Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  // ── Métricas
  const loggedHours = logEntries.reduce((sum, e) => sum + (e.hours ?? 0), 0);
  const workHours = workItems.reduce((sum, w) => sum + (w.hours ?? 0), 0);
  const totalHours = loggedHours + workHours;
  const lastActivity = [logEntries[0]?.entry_date, workItems[0]?.work_date]
    .filter(Boolean)
    .sort()
    .at(-1);
  const lastActivityDays = lastActivity ? daysFromToday(lastActivity) : null;
  const paid = invoices.filter((i) => i.status === "pagada").reduce((sum, i) => sum + i.total, 0);
  const pendingInvoices = invoices
    .filter((i) => i.status === "enviada" || i.status === "vencida")
    .reduce((sum, i) => sum + i.total, 0);
  const workTotal = workItems.reduce((sum, w) => sum + w.amount, 0);
  const openTasks = tasks.filter((t) => t.status !== "completada");
  const doneTasks = tasks.filter((t) => t.status === "completada");

  // ── Acciones
  const handleDeleteProject = async () => {
    const ok = await confirm({
      title: "¿Eliminar proyecto?",
      description: `"${project.name}" se eliminará junto con sus tareas y registros de bitácora. Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar proyecto",
    });
    if (!ok) return;
    setIsDeleting(true);
    const done = await runWithFeedback(
      async () => {
        const supabase = createClient();
        const { error } = await supabase.from("projects").delete().eq("id", project.id);
        if (error) throw error;
        return true;
      },
      { loading: "Eliminando proyecto...", success: "Proyecto eliminado", error: "No se pudo eliminar" }
    );
    if (done) router.push("/projects");
    else setIsDeleting(false);
  };

  const handleDeleteLog = async (entry: LogEntryRecord) => {
    const ok = await confirm({ title: "¿Eliminar registro?", description: "Se quitará de la bitácora." });
    if (!ok) return false;
    const deleted = await deleteLogEntry(entry.id);
    if (deleted) setLogEntries((prev) => prev.filter((e) => e.id !== entry.id));
    return deleted;
  };

  return (
    <AppShell>
      {/* Encabezado */}
      <div className="space-y-4">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Proyectos
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{project.name}</h1>
              <Badge className={getProjectStatusClassName(project.status)}>
                {getProjectStatusLabel(project.status)}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {project.client ? (
                <>
                  Cliente: <span className="text-foreground">{project.client.alias || project.client.name}</span>
                </>
              ) : (
                "Sin cliente asignado"
              )}
              {project.description ? ` · ${project.description}` : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsEditing(true)}>
              <Pencil /> Editar
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={handleDeleteProject}
              loading={isDeleting}
              className="text-muted-foreground hover:border-destructive/50 hover:text-destructive"
            >
              {!isDeleting ? <Trash2 /> : null}
              <span className="sr-only">Eliminar</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Métricas */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="Última actividad"
          value={lastActivity ? formatRelative(lastActivity) : "Sin registros"}
          hint={lastActivity ? formatDate(lastActivity) : "Registrá el primer avance"}
          tone={
            project.status === "activo" && (lastActivityDays === null || lastActivityDays < -7)
              ? "warning"
              : undefined
          }
        />
        <Metric
          label="Horas registradas"
          value={formatHours(totalHours)}
          hint={`${logEntries.length} registro${logEntries.length !== 1 ? "s" : ""} en bitácora`}
        />
        <Metric
          label="Cobrado"
          value={formatPrice(paid)}
          hint={project.price ? `de ${formatPrice(project.price)} presupuestado` : "Sin precio cargado"}
        />
        <Metric
          label="Por cobrar"
          value={formatPrice(pendingInvoices)}
          hint={workTotal > 0 ? `${formatPrice(workTotal)} en trabajos` : "Facturas enviadas o vencidas"}
          tone={invoices.some((i) => i.status === "vencida") ? "danger" : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Columna principal */}
        <div className="min-w-0 space-y-6">
          <NextStepCard
            project={project}
            onSaved={(nextStep) => setProject((p) => (p ? { ...p, next_step: nextStep } : p))}
          />

          <Card className="border-primary/30">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Registrar avance</CardTitle>
              <CardDescription>Qué hiciste hoy en este proyecto.</CardDescription>
            </CardHeader>
            <CardContent>
              <LogEntryForm
                projectId={project.id}
                placeholder="Ej: Terminé la sección de contacto, falta revisar responsive"
                onCreated={(entry) =>
                  setLogEntries((prev) =>
                    [entry, ...prev].sort((a, b) =>
                      `${b.entry_date}|${b.created_at}`.localeCompare(`${a.entry_date}|${a.created_at}`)
                    )
                  )
                }
              />
            </CardContent>
          </Card>

          <div>
            <h2 className="mb-3 text-lg font-semibold">Historial</h2>
            {timelineGroups.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  Todavía no hay actividad. Los registros de bitácora, trabajos y facturas de este
                  proyecto van a aparecer acá.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-5">
                {timelineGroups.map(([date, items]) => (
                  <section key={date}>
                    <h3 className="mb-1 text-sm font-semibold capitalize text-muted-foreground">
                      {formatDayLabel(date)}
                    </h3>
                    <Card>
                      <CardContent className="space-y-0.5 p-1.5">
                        {items.map((item) => {
                          if (item.kind === "log") {
                            return (
                              <LogEntryItem
                                key={`log-${item.entry.id}`}
                                entry={item.entry}
                                showProject={false}
                                onUpdated={(updated) =>
                                  setLogEntries((prev) =>
                                    prev.map((e) => (e.id === updated.id ? updated : e))
                                  )
                                }
                                onDelete={handleDeleteLog}
                              />
                            );
                          }
                          if (item.kind === "work") {
                            return (
                              <TimelineRow
                                key={`work-${item.item.id}`}
                                icon={<Hammer className="h-3.5 w-3.5" />}
                                title={item.item.title}
                                meta={[
                                  WORK_LABELS[item.item.status],
                                  item.item.hours ? formatHours(item.item.hours) : null,
                                ]}
                                amount={item.item.amount}
                                href="/work"
                              />
                            );
                          }
                          return (
                            <TimelineRow
                              key={`inv-${item.invoice.id}`}
                              icon={<FileText className="h-3.5 w-3.5" />}
                              title={`Factura ${item.invoice.invoice_number ?? ""}`.trim()}
                              meta={[
                                INVOICE_LABELS[item.invoice.status],
                                item.invoice.due_date ? `vence ${formatDate(item.invoice.due_date)}` : null,
                              ]}
                              amount={item.invoice.total}
                              href="/invoices"
                            />
                          );
                        })}
                      </CardContent>
                    </Card>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Columna lateral */}
        <aside className="space-y-6">
          <TasksCard
            project={project}
            openTasks={openTasks}
            doneCount={doneTasks.length}
            onChange={setTasks}
          />

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Datos del proyecto</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <InfoRow label="Inicio">{formatDate(project.initial_date, "—")}</InfoRow>
              <InfoRow label="Entrega">
                {project.finish_date ? (
                  <DueLabel date={project.finish_date} done={project.status !== "activo"} />
                ) : (
                  "—"
                )}
              </InfoRow>
              <Separator />
              <InfoRow label="Precio">{formatPrice(project.price)}</InfoRow>
              <InfoRow label="Anticipo">{formatPrice(project.pre_payment)}</InfoRow>
              <Separator />
              <InfoRow label="Dominio">
                <RenewalLabel date={project.domain} />
              </InfoRow>
              <InfoRow label="Hosting">
                <RenewalLabel date={project.hosting} />
              </InfoRow>
              <InfoRow label="Storage">
                {project.cloud_storage ? <RenewalLabel date={project.cloud_storage_date} /> : "No"}
              </InfoRow>
            </CardContent>
          </Card>
        </aside>
      </div>

      <EditProject
        project={isEditing ? project : undefined}
        open={isEditing}
        onOpenChange={setIsEditing}
        onUpdated={(updated) => {
          setProject(updated);
          setIsEditing(false);
        }}
      />
      {confirmDialog}
    </AppShell>
  );
}

// ─── Próximo paso ────────────────────────────────────────────────────────────

function NextStepCard({
  project,
  onSaved,
}: {
  project: ProjectRecord;
  onSaved: (nextStep: string | null) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [value, setValue] = useState(project.next_step ?? "");
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    const next = value.trim() || null;
    const ok = await runWithFeedback(
      async () => {
        const supabase = createClient();
        const { error } = await supabase.from("projects").update({ next_step: next }).eq("id", project.id);
        if (error) throw error;
        return true;
      },
      { loading: "Guardando próximo paso...", success: "Próximo paso guardado", error: "No se pudo guardar" }
    );
    setIsSaving(false);
    if (ok) {
      onSaved(next);
      setIsEditing(false);
    }
  };

  return (
    <Card className="bg-gradient-to-br from-primary/10 via-card to-card">
      <CardContent className="flex gap-3 p-4">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
          <Target className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Próximo paso</p>
          {isEditing ? (
            <div className="mt-2 space-y-2">
              <Textarea
                value={value}
                onChange={(e) => setValue(e.target.value)}
                rows={2}
                maxLength={2000}
                autoFocus
                disabled={isSaving}
                placeholder="Ej: Esperar feedback del cliente sobre el diseño de la home"
                className="resize-none bg-background/60"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save();
                  if (e.key === "Escape") setIsEditing(false);
                }}
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)} disabled={isSaving}>
                  Cancelar
                </Button>
                <Button size="sm" onClick={save} loading={isSaving}>
                  {!isSaving ? <Check /> : null} Guardar
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setValue(project.next_step ?? "");
                setIsEditing(true);
              }}
              className="mt-1 w-full text-left"
            >
              {project.next_step ? (
                <p className="whitespace-pre-wrap text-sm">{project.next_step}</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Definí qué sigue para retomar este proyecto sin pensar. Clic para escribir.
                </p>
              )}
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Tareas del proyecto ────────────────────────────────────────────────────

function TasksCard({
  project,
  openTasks,
  doneCount,
  onChange,
}: {
  project: ProjectRecord;
  openTasks: ProjectTask[];
  doneCount: number;
  onChange: React.Dispatch<React.SetStateAction<ProjectTask[]>>;
}) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const addTask = async () => {
    const text = title.trim();
    if (!text) return;
    setIsAdding(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Tu sesión expiró");
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          user_id: user.id,
          project_id: project.id,
          client_id: project.client_id,
          title: text,
          due_date: dueDate || null,
        })
        .select("id, title, status, priority, due_date")
        .single();
      if (error) throw error;
      onChange((prev) => [...prev, data as ProjectTask]);
      setTitle("");
      setDueDate("");
      toast.success("Tarea agregada");
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudo crear la tarea"));
    } finally {
      setIsAdding(false);
    }
  };

  const complete = async (task: ProjectTask) => {
    setTogglingId(task.id);
    const newStatus: TaskStatus = "completada";
    const supabase = createClient();
    const { error } = await supabase.from("tasks").update({ status: newStatus }).eq("id", task.id);
    setTogglingId(null);
    if (error) {
      toast.error(error.message || "No se pudo actualizar la tarea");
      return;
    }
    onChange((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)));
    toast.success("Tarea completada");
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          Tareas pendientes
          <span className="text-xs font-normal text-muted-foreground">
            {doneCount} completada{doneCount !== 1 ? "s" : ""}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {openTasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay tareas pendientes.</p>
        ) : (
          <ul className="space-y-1">
            {openTasks.map((task) => (
              <li key={task.id} className="flex items-start gap-2.5 rounded-md px-1 py-1.5">
                {togglingId === task.id ? (
                  <span className="mt-0.5 h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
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
                  {task.due_date ? (
                    <p className="text-xs">
                      <DueLabel date={task.due_date} />
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex gap-2 border-t pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void addTask();
          }}
        >
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nueva tarea..."
            className="h-8"
            disabled={isAdding}
          />
          <Input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-8 w-[130px] shrink-0"
            aria-label="Fecha límite"
            disabled={isAdding}
          />
          <Button type="submit" size="icon" className="h-8 w-8 shrink-0" loading={isAdding} disabled={!title.trim()}>
            {!isAdding ? <Plus /> : null}
            <span className="sr-only">Agregar</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ─── Piezas chicas ──────────────────────────────────────────────────────────

function Metric({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "warning" | "danger";
}) {
  return (
    <Card
      className={
        tone === "warning"
          ? "border-warning/40"
          : tone === "danger"
          ? "border-destructive/50"
          : undefined
      }
    >
      <CardContent className="p-4">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p
          className={`mt-1 truncate text-xl font-bold first-letter:uppercase ${
            tone === "warning" ? "text-warning" : tone === "danger" ? "text-destructive" : ""
          }`}
        >
          {value}
        </p>
        {hint ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

function TimelineRow({
  icon,
  title,
  meta,
  amount,
  href,
}: {
  icon: React.ReactNode;
  title: string;
  meta: Array<string | null>;
  amount: number;
  href: string;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-accent/40">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{title}</p>
        <p className="text-xs text-muted-foreground">{meta.filter(Boolean).join(" · ")}</p>
      </div>
      <span className="shrink-0 text-sm font-medium">{formatPrice(amount)}</span>
    </Link>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

function DueLabel({ date, done = false }: { date: string; done?: boolean }) {
  const diff = daysFromToday(date);
  const className =
    done || diff === null
      ? "text-muted-foreground"
      : diff < 0
      ? "text-destructive"
      : diff <= 3
      ? "text-warning"
      : "text-muted-foreground";
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <Clock className="h-3 w-3" />
      {formatDate(date)}
      {!done && diff !== null ? ` · ${formatRelative(date)}` : ""}
    </span>
  );
}

function RenewalLabel({ date }: { date: string | null }) {
  const next = nextRenewalDate(date);
  if (!next) return <span className="text-muted-foreground">—</span>;
  const diff = daysFromToday(next) ?? 0;
  const className = diff <= 15 ? "text-destructive" : diff <= 45 ? "text-warning" : "";
  return (
    <span className={className}>
      {formatDate(next)}
      <span className="ml-1 text-xs text-muted-foreground">({diff === 0 ? "hoy" : `${diff}d`})</span>
    </span>
  );
}
