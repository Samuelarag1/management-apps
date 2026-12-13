"use client";

import { createClient } from "@/lib/supabase/client";
import { getClientStatusClassName } from "@/lib/status";
import type { ClientRecord } from "@/types/entities";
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
import { Search, Mail, Phone, MapPin, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ModalClients } from "./components/createUser";
import { useDeferredValue, useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import SpinnerOverlay from "@/components/spinner-overlay";
import { ClientModal } from "./components/userDetails";
import { EditClient } from "./components/editClient";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm-dialog";

export default function ClientesPage() {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [clientDetail, setClientDetail] = useState<ClientRecord>();
  const [editingClient, setEditingClient] = useState<ClientRecord>();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadClients() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("clients")
          .select("*, projects(id, name, status, finish_date)")
          .order("created_at", { ascending: false });

        if (error) throw error;

        if (!cancelled) {
          setClients((data ?? []) as ClientRecord[]);
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(
            error instanceof Error
              ? error.message
              : "No se pudieron cargar los clientes"
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadClients();
    return () => { cancelled = true; };
  }, []);

  const filteredClients = clients.filter((client) => {
    const query = deferredSearch.trim().toLowerCase();
    if (!query) return true;
    return [
      client.name,
      client.alias,
      client.email ?? "",
      client.location ?? "",
      client.phone_number ?? "",
    ].some((value) => value.toLowerCase().includes(query));
  });

  const [confirm, confirmDialog] = useConfirm();

  const handleOnDelete = async (id: string) => {
    const client = clients.find((c) => c.id === id);
    const ok = await confirm({
      title: "¿Eliminar cliente?",
      description: `${client?.name ?? "El cliente"} se eliminará. Sus proyectos quedarán sin cliente asignado.`,
    });
    if (!ok) return;
    try {
      setIsDeleting(true);
      const supabase = createClient();
      const { error } = await supabase.from("clients").delete().eq("id", id);
      if (error) throw error;

      setClients((prev) => prev.filter((client) => client.id !== id));
      setClientDetail((prev) => (prev?.id === id ? undefined : prev));
      toast.success("Cliente eliminado correctamente");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo eliminar el cliente"
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreatedClient = (client: ClientRecord) => {
    setClients((prev) => [client, ...prev]);
  };

  const handleUpdatedClient = (updated: ClientRecord) => {
    setClients((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setClientDetail((prev) => (prev?.id === updated.id ? updated : prev));
    setEditingClient(undefined);
  };

  return (
    <>
      <div className="flex min-h-screen flex-col">
        <DashboardHeader />
        <div className="flex flex-1">
          <Sidebar />
          <main className="min-w-0 flex-1 pb-20 lg:pb-0">
            <div className="container mx-auto p-4 md:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight">
                    Clientes
                  </h1>
                  <p className="text-muted-foreground">
                    Gestiona tus clientes y sus proyectos
                  </p>
                </div>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="search"
                      placeholder="Buscar cliente..."
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      className="w-full appearance-none bg-background pl-8 shadow-none sm:w-[200px] lg:w-[280px]"
                    />
                  </div>
                  <ModalClients
                    title="Nuevo cliente"
                    onCreated={handleCreatedClient}
                  />
                </div>
              </div>

              <Card className="mt-6">
                <CardHeader>
                  <CardTitle>Todos los clientes</CardTitle>
                  <CardDescription>
                    Lista de contactos, estado y proyectos asociados.
                  </CardDescription>
                </CardHeader>
                {isLoading ? (
                  <CardContent className="space-y-4">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-start gap-6"
                      >
                        <Skeleton className="h-12 w-12 rounded-full" />
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-[250px]" />
                          <Skeleton className="h-4 w-[200px]" />
                        </div>
                      </div>
                    ))}
                  </CardContent>
                ) : filteredClients.length === 0 ? (
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      {clients.length === 0
                        ? "Aún no tenés clientes. Creá el primero."
                        : "No hay clientes que coincidan con la búsqueda."}
                    </p>
                  </CardContent>
                ) : (
                  <CardContent>
                    <div className="divide-y">
                      {filteredClients.map((client) => (
                        <div
                          key={client.id}
                          className="flex min-w-0 items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
                        >
                          {/* Avatar + nombre */}
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar className="h-10 w-10 shrink-0">
                              <AvatarFallback className="text-sm">
                                {client.name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h3 className="truncate font-semibold text-sm">
                                  {client.alias}
                                </h3>
                                <Badge
                                  className={getClientStatusClassName(client.status)}
                                >
                                  {client.status}
                                </Badge>
                              </div>
                              <p className="truncate text-xs text-muted-foreground">
                                {client.name}
                              </p>
                              {/* Contacto — visible en mobile */}
                              <div className="mt-1 flex flex-col gap-0.5 sm:hidden">
                                {client.email && (
                                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Mail className="h-3 w-3 shrink-0" />
                                    <span className="truncate">{client.email}</span>
                                  </div>
                                )}
                                {client.phone_number && (
                                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Phone className="h-3 w-3 shrink-0" />
                                    <span className="truncate">{client.phone_number}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Contacto — visible en desktop */}
                          <div className="hidden min-w-0 flex-1 sm:grid sm:grid-cols-3 sm:gap-2">
                            <div className="flex items-center gap-1.5 text-sm min-w-0">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate text-muted-foreground">{client.email ?? "—"}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-sm min-w-0">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate text-muted-foreground">{client.phone_number ?? "—"}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-sm min-w-0">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate text-muted-foreground">{client.location ?? "—"}</span>
                            </div>
                          </div>

                          {/* Acciones */}
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="hidden text-xs text-muted-foreground sm:block">
                              {client.projects.length} proy.
                            </span>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon">
                                  <MoreHorizontal className="h-4 w-4" />
                                  <span className="sr-only">Acciones</span>
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setClientDetail(client)}>
                                  Ver detalles
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setEditingClient(client)}>
                                  Editar
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => handleOnDelete(client.id)}
                                >
                                  Eliminar
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                )}
              </Card>
            </div>
          </main>
        </div>
        <MobileNav />
        {confirmDialog}
      </div>
      {isDeleting ? <SpinnerOverlay /> : null}
      <ClientModal
        clientDetail={clientDetail}
        setClientDetail={setClientDetail}
        onDelete={handleOnDelete}
        onEdit={(c) => {
          setClientDetail(undefined);
          setEditingClient(c);
        }}
      />
      <EditClient
        client={editingClient}
        open={!!editingClient}
        onOpenChange={(open) => { if (!open) setEditingClient(undefined); }}
        onUpdated={handleUpdatedClient}
      />
    </>
  );
}
