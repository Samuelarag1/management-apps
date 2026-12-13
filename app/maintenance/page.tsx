"use client";

import { createClient } from "@/lib/supabase/client";
import type { MaintenanceRecord, MaintenanceStatus } from "@/types/entities";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DashboardHeader } from "@/components/dashboard-header";
import { MobileNav } from "@/components/mobile-nav";
import { Sidebar } from "@/components/sidebar";
import { Input } from "@/components/ui/input";
import { Search, MoreHorizontal, Play, Pause } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreateMaintenance } from "./components/createMaintenance";
import { EditMaintenance } from "./components/editMaintenance";
import { useDeferredValue, useEffect, useState } from "react";
import { toast } from "sonner";
import { runWithFeedback } from "@/lib/feedback";
import { useConfirm } from "@/components/confirm-dialog";
import { formatPrice } from "@/utils/numberUtils";

const STATUS_LABELS: Record<MaintenanceStatus, string> = {
  activo: "Activo",
  pausado: "Pausado",
  cancelado: "Cancelado",
};

function statusVariant(
  status: MaintenanceStatus
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "activo") return "default";
  if (status === "pausado") return "secondary";
  return "destructive";
}

function MaintenanceRow({
  item,
  onToggle,
  onDelete,
  onEdit,
}: {
  item: MaintenanceRecord;
  onToggle: (id: string, status: MaintenanceStatus) => void;
  onDelete: (id: string) => void;
  onEdit: (item: MaintenanceRecord) => void;
}) {
  const isActive = item.status === "activo";

  return (
    <div className="grid grid-cols-7 gap-4 p-4 items-center text-sm">
      <div className="col-span-2">
        <p className="font-medium">{item.name}</p>
        <p className="text-muted-foreground text-xs">
          {item.clients?.alias ?? "Sin cliente"}
        </p>
      </div>
      <div className="text-muted-foreground">{item.projects?.name ?? "—"}</div>
      <div className="font-semibold">{formatPrice(item.amount)}<span className="text-xs font-normal text-muted-foreground">/mes</span></div>
      <div className="text-muted-foreground">Día {item.billing_day}</div>
      <div>
        <Badge variant={statusVariant(item.status)}>
          {STATUS_LABELS[item.status]}
        </Badge>
      </div>
      <div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Acciones</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(item)}>
              Editar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {isActive ? (
              <DropdownMenuItem onClick={() => onToggle(item.id, "pausado")}>
                <Pause className="mr-2 h-4 w-4" />
                Pausar
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => onToggle(item.id, "activo")}>
                <Play className="mr-2 h-4 w-4" />
                Activar
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => onDelete(item.id)}
            >
              Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function MaintenanceTable({
  title,
  description,
  items,
  onToggle,
  onDelete,
  onEdit,
  isLoading,
}: {
  title: string;
  description: string;
  items: MaintenanceRecord[];
  onToggle: (id: string, status: MaintenanceStatus) => void;
  onDelete: (id: string) => void;
  onEdit: (item: MaintenanceRecord) => void;
  isLoading: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay mantenimientos aquí.</p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden rounded-md border md:block">
              <div className="grid grid-cols-7 gap-4 p-4 text-sm font-medium text-muted-foreground">
                <div className="col-span-2">Servicio</div>
                <div>Proyecto</div>
                <div>Monto</div>
                <div>Cobro</div>
                <div>Estado</div>
                <div />
              </div>
              <div className="divide-y">
                {items.map((item) => (
                  <MaintenanceRow
                    key={item.id}
                    item={item}
                    onToggle={onToggle}
                    onDelete={onDelete}
                    onEdit={onEdit}
                  />
                ))}
              </div>
            </div>

            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {items.map((item) => (
                <div key={item.id} className="rounded-lg border p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold leading-tight">{item.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {item.clients?.alias ?? "Sin cliente"}
                      </p>
                    </div>
                    <Badge variant={statusVariant(item.status)}>
                      {STATUS_LABELS[item.status]}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">Proyecto</p>
                      <p>{item.projects?.name ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Monto</p>
                      <p className="font-semibold">{formatPrice(item.amount)}<span className="text-xs font-normal text-muted-foreground">/mes</span></p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Día de cobro</p>
                      <p>Día {item.billing_day}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1" onClick={() => onEdit(item)}>
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => onToggle(item.id, item.status === "activo" ? "pausado" : "activo")}
                    >
                      {item.status === "activo" ? <><Pause className="mr-1 h-3 w-3" />Pausar</> : <><Play className="mr-1 h-3 w-3" />Activar</>}
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => onDelete(item.id)}>
                      Eliminar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function MantenimientosPage() {
  const [items, setItems] = useState<MaintenanceRecord[]>([]);
  const [editingItem, setEditingItem] = useState<MaintenanceRecord>();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("maintenances")
          .select("*, clients(name, alias), projects(name)")
          .order("created_at", { ascending: false });

        if (error) throw error;
        if (!cancelled) setItems((data ?? []) as MaintenanceRecord[]);
      } catch (error) {
        if (!cancelled)
          toast.error(
            error instanceof Error
              ? error.message
              : "No se pudieron cargar los mantenimientos"
          );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const [confirm, confirmDialog] = useConfirm();

  const handleToggle = async (id: string, newStatus: MaintenanceStatus) => {
    await runWithFeedback(
      async () => {
        const supabase = createClient();
        const { error } = await supabase
          .from("maintenances")
          .update({ status: newStatus })
          .eq("id", id);
        if (error) throw error;
        setItems((prev) =>
          prev.map((m) => (m.id === id ? { ...m, status: newStatus } : m))
        );
      },
      {
        loading: "Actualizando...",
        success: newStatus === "activo" ? "Mantenimiento activado" : "Mantenimiento pausado",
        error: "No se pudo actualizar",
      }
    );
  };

  const handleDelete = async (id: string) => {
    const item = items.find((m) => m.id === id);
    const ok = await confirm({
      title: "¿Eliminar mantenimiento?",
      description: item ? `"${item.name}" se eliminará definitivamente.` : undefined,
    });
    if (!ok) return;
    await runWithFeedback(
      async () => {
        const supabase = createClient();
        const { error } = await supabase.from("maintenances").delete().eq("id", id);
        if (error) throw error;
        setItems((prev) => prev.filter((m) => m.id !== id));
      },
      { loading: "Eliminando...", success: "Mantenimiento eliminado", error: "No se pudo eliminar" }
    );
  };

  const handleCreated = (m: MaintenanceRecord) => {
    setItems((prev) => [m, ...prev]);
  };

  const handleUpdated = (updated: MaintenanceRecord) => {
    setItems((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    setEditingItem(undefined);
  };

  const filtered = items.filter((m) => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return true;
    return [m.name, m.clients?.alias ?? "", m.projects?.name ?? ""].some((v) =>
      v.toLowerCase().includes(q)
    );
  });

  const active = filtered.filter((m) => m.status === "activo");
  const paused = filtered.filter((m) => m.status === "pausado");
  const cancelled = filtered.filter((m) => m.status === "cancelado");

  const monthlyIncome = items
    .filter((m) => m.status === "activo")
    .reduce((sum, m) => sum + m.amount, 0);

  const activeCount = items.filter((m) => m.status === "activo").length;

  return (
    <div className="flex min-h-screen flex-col">
      <DashboardHeader />
      <div className="flex flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 pb-20 lg:pb-0">
          <div className="container mx-auto p-4 md:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  Mantenimientos
                </h1>
                <p className="text-muted-foreground">
                  Servicios recurrentes que cobrás mes a mes
                </p>
              </div>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="search"
                    placeholder="Buscar..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full appearance-none bg-background pl-8 shadow-none sm:w-[200px] lg:w-[280px]"
                  />
                </div>
                <CreateMaintenance onCreated={handleCreated} />
              </div>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    Activos
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{activeCount}</div>
                  <p className="text-xs text-muted-foreground">
                    servicios corriendo
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    Ingreso mensual
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">
                    {formatPrice(monthlyIncome)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    de mantenimientos activos
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    Pausados / Cancelados
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">
                    {paused.length + cancelled.length}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {paused.length} pausados, {cancelled.length} cancelados
                  </p>
                </CardContent>
              </Card>
            </div>

            <Tabs defaultValue="todos" className="mt-6">
              <TabsList>
                <TabsTrigger value="todos">
                  Todos ({filtered.length})
                </TabsTrigger>
                <TabsTrigger value="activos">
                  Activos ({active.length})
                </TabsTrigger>
                <TabsTrigger value="pausados">
                  Pausados ({paused.length})
                </TabsTrigger>
              </TabsList>
              <TabsContent value="todos" className="space-y-4">
                <MaintenanceTable
                  title="Todos los mantenimientos"
                  description="Lista completa de servicios recurrentes"
                  items={filtered}
                  onToggle={handleToggle}
                  onDelete={handleDelete}
                  onEdit={setEditingItem}
                  isLoading={isLoading}
                />
              </TabsContent>
              <TabsContent value="activos" className="space-y-4">
                <MaintenanceTable
                  title="Mantenimientos activos"
                  description="Servicios que se cobran actualmente"
                  items={active}
                  onToggle={handleToggle}
                  onDelete={handleDelete}
                  onEdit={setEditingItem}
                  isLoading={isLoading}
                />
              </TabsContent>
              <TabsContent value="pausados" className="space-y-4">
                <MaintenanceTable
                  title="Mantenimientos pausados"
                  description="Servicios temporalmente suspendidos"
                  items={paused}
                  onToggle={handleToggle}
                  onDelete={handleDelete}
                  onEdit={setEditingItem}
                  isLoading={isLoading}
                />
              </TabsContent>
            </Tabs>
          </div>
        </main>
      </div>
      <MobileNav />
      {confirmDialog}
      <EditMaintenance
        maintenance={editingItem}
        open={!!editingItem}
        onOpenChange={(open) => { if (!open) setEditingItem(undefined); }}
        onUpdated={handleUpdated}
      />
    </div>
  );
}
