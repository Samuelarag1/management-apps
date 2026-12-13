"use client";

import { AppShell, PageHeader } from "@/components/app-shell";
import { useConfirm } from "@/components/confirm-dialog";
import { LOG_ENTRY_SELECT, LogEntryForm } from "@/components/log/log-entry-form";
import { LogEntryItem } from "@/components/log/log-entry-item";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoadingBlock, Spinner } from "@/components/ui/spinner";
import { getErrorMessage } from "@/lib/feedback";
import { deleteLogEntry } from "@/lib/log-actions";
import { createClient } from "@/lib/supabase/client";
import { useProjectOptions } from "@/lib/use-project-options";
import type { LogEntryRecord } from "@/types/entities";
import { formatDayLabel, startOfWeekISO, todayISO } from "@/utils/dateUtils";
import { formatHours } from "@/utils/numberUtils";
import { BookOpen, Search } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

const PAGE_SIZE = 60;
const ALL = "all";
const GENERAL = "general";

export default function BitacoraPage() {
  const [entries, setEntries] = useState<LogEntryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [projectFilter, setProjectFilter] = useState<string>(ALL);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const { projects } = useProjectOptions();
  const [confirm, confirmDialog] = useConfirm();

  const fetchPage = useCallback(
    async (offset: number) => {
      const supabase = createClient();
      let query = supabase
        .from("log_entries")
        .select(LOG_ENTRY_SELECT)
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);
      if (projectFilter === GENERAL) query = query.is("project_id", null);
      else if (projectFilter !== ALL) query = query.eq("project_id", projectFilter);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as LogEntryRecord[];
    },
    [projectFilter]
  );

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchPage(0)
      .then((page) => {
        if (cancelled) return;
        setEntries(page);
        setHasMore(page.length === PAGE_SIZE);
      })
      .catch((error) => {
        if (!cancelled) toast.error(getErrorMessage(error, "No se pudo cargar la bitácora"));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchPage]);

  const loadMore = async () => {
    setIsLoadingMore(true);
    try {
      const page = await fetchPage(entries.length);
      setEntries((prev) => [...prev, ...page]);
      setHasMore(page.length === PAGE_SIZE);
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudieron cargar más registros"));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleCreated = (entry: LogEntryRecord) => {
    const matchesFilter =
      projectFilter === ALL ||
      (projectFilter === GENERAL ? entry.project_id === null : entry.project_id === projectFilter);
    if (!matchesFilter) return;
    setEntries((prev) =>
      [entry, ...prev].sort((a, b) =>
        a.entry_date === b.entry_date
          ? b.created_at.localeCompare(a.created_at)
          : b.entry_date.localeCompare(a.entry_date)
      )
    );
  };

  const handleUpdated = (updated: LogEntryRecord) => {
    setEntries((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
  };

  const handleDelete = async (entry: LogEntryRecord) => {
    const ok = await confirm({
      title: "¿Eliminar registro?",
      description: "Se quitará de la bitácora definitivamente.",
    });
    if (!ok) return false;
    const deleted = await deleteLogEntry(entry.id);
    if (deleted) setEntries((prev) => prev.filter((e) => e.id !== entry.id));
    return deleted;
  };

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) =>
      [e.content, e.projects?.name ?? ""].some((v) => v.toLowerCase().includes(q))
    );
  }, [entries, deferredSearch]);

  const groups = useMemo(() => {
    const map = new Map<string, LogEntryRecord[]>();
    for (const entry of filtered) {
      const list = map.get(entry.entry_date) ?? [];
      list.push(entry);
      map.set(entry.entry_date, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  // Resumen semanal (sobre lo cargado: la primera página siempre cubre la semana actual
  // salvo que registres más de 60 entradas por semana).
  const weekStart = startOfWeekISO();
  const today = todayISO();
  const weekEntries = entries.filter((e) => e.entry_date >= weekStart);
  const weekHours = weekEntries.reduce((sum, e) => sum + (e.hours ?? 0), 0);
  const todayHours = entries
    .filter((e) => e.entry_date === today)
    .reduce((sum, e) => sum + (e.hours ?? 0), 0);
  const activeDays = new Set(weekEntries.map((e) => e.entry_date)).size;
  const byProject = (() => {
    const map = new Map<string, { name: string; hours: number; count: number }>();
    for (const e of weekEntries) {
      const key = e.projects?.id ?? GENERAL;
      const current = map.get(key) ?? { name: e.projects?.name ?? "General", hours: 0, count: 0 };
      current.hours += e.hours ?? 0;
      current.count += 1;
      map.set(key, current);
    }
    return Array.from(map.values()).sort((a, b) => b.hours - a.hours || b.count - a.count);
  })();
  const maxProjectHours = Math.max(1, ...byProject.map((p) => p.hours));

  return (
    <AppShell>
      <PageHeader
        title="Bitácora"
        description="Lo que hacés cada día, por proyecto. Tu historial de avances."
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-6">
          <Card className="border-primary/30">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Nuevo registro</CardTitle>
            </CardHeader>
            <CardContent>
              <LogEntryForm onCreated={handleCreated} autoFocus />
            </CardContent>
          </Card>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Buscar en la bitácora..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger className="sm:w-[240px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos los proyectos</SelectItem>
                <SelectItem value={GENERAL}>General (sin proyecto)</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <LoadingBlock label="Cargando bitácora..." />
          ) : groups.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                <BookOpen className="h-8 w-8 text-primary/60" />
                <p className="font-medium">
                  {search ? "No hay registros que coincidan" : "Todavía no hay registros"}
                </p>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Anotá en una línea qué hiciste hoy. Con el tiempo esto se convierte en el
                  historial completo de cada proyecto.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-5">
              {groups.map(([date, dayEntries]) => {
                const dayHours = dayEntries.reduce((sum, e) => sum + (e.hours ?? 0), 0);
                return (
                  <section key={date}>
                    <div className="sticky top-16 z-10 -mx-1 mb-1 flex items-baseline justify-between bg-background/85 px-1 py-1.5 backdrop-blur">
                      <h2 className="text-sm font-semibold capitalize">{formatDayLabel(date)}</h2>
                      <span className="text-xs text-muted-foreground">
                        {dayEntries.length} registro{dayEntries.length !== 1 ? "s" : ""}
                        {dayHours > 0 ? ` · ${formatHours(dayHours)}` : ""}
                      </span>
                    </div>
                    <Card>
                      <CardContent className="space-y-0.5 p-1.5">
                        {dayEntries.map((entry) => (
                          <LogEntryItem
                            key={entry.id}
                            entry={entry}
                            onUpdated={handleUpdated}
                            onDelete={handleDelete}
                          />
                        ))}
                      </CardContent>
                    </Card>
                  </section>
                );
              })}
              {hasMore ? (
                <div className="flex justify-center">
                  <Button variant="outline" onClick={loadMore} loading={isLoadingMore}>
                    {isLoadingMore ? "Cargando..." : "Cargar registros anteriores"}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Esta semana</CardTitle>
              <CardDescription>Desde el lunes</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Spinner label="Calculando..." />
              ) : (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <Stat label="Horas" value={formatHours(weekHours)} />
                  <Stat label="Hoy" value={formatHours(todayHours)} />
                  <Stat label="Días" value={`${activeDays}/7`} />
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Por proyecto</CardTitle>
              <CardDescription>Horas registradas esta semana</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading ? (
                <Spinner label="Calculando..." />
              ) : byProject.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin registros esta semana.</p>
              ) : (
                byProject.map((p) => (
                  <div key={p.name} className="space-y-1">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="truncate">{p.name}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {p.hours > 0 ? formatHours(p.hours) : `${p.count} reg.`}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(4, (p.hours / maxProjectHours) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
      {confirmDialog}
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/50 px-2 py-2.5">
      <div className="text-lg font-bold leading-none">{value}</div>
      <div className="mt-1 text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  );
}
