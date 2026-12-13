"use client";

import { createClient } from "@/lib/supabase/client";
import { getErrorMessage } from "@/lib/feedback";
import { useProjectOptions } from "@/lib/use-project-options";
import type { LogEntryRecord } from "@/types/entities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { todayISO } from "@/utils/dateUtils";
import { Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const LOG_ENTRY_SELECT = "id, created_at, project_id, entry_date, content, hours, projects(id, name)";

interface LogEntryFormProps {
  /** Si se pasa, el registro queda fijo a ese proyecto y no se muestra el selector. */
  projectId?: string;
  onCreated?: (entry: LogEntryRecord) => void | Promise<void>;
  placeholder?: string;
  autoFocus?: boolean;
  /** Indica que hay un refresco en curso tras guardar (mantiene el spinner). */
  pending?: boolean;
}

const NO_PROJECT = "none";

export function LogEntryForm({
  projectId,
  onCreated,
  placeholder = "¿Qué hiciste? Ej: Ajusté el checkout y envié la propuesta al cliente",
  autoFocus,
  pending = false,
}: LogEntryFormProps) {
  const { projects, isLoading: loadingProjects } = useProjectOptions(!projectId);
  const [content, setContent] = useState("");
  const [selectedProject, setSelectedProject] = useState<string>(NO_PROJECT);
  const [hours, setHours] = useState("");
  const [date, setDate] = useState(todayISO());
  const [isSaving, setIsSaving] = useState(false);

  const submit = async () => {
    const text = content.trim();
    if (!text) {
      toast.error("Escribí qué hiciste");
      return;
    }
    const parsedHours = hours ? Number(hours.replace(",", ".")) : null;
    if (parsedHours !== null && (Number.isNaN(parsedHours) || parsedHours < 0 || parsedHours > 24)) {
      toast.error("Las horas tienen que ser un número entre 0 y 24");
      return;
    }

    setIsSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Tu sesión expiró. Volvé a iniciar sesión.");

      const targetProject = projectId ?? (selectedProject === NO_PROJECT ? null : selectedProject);
      const { data, error } = await supabase
        .from("log_entries")
        .insert({
          user_id: user.id,
          project_id: targetProject,
          entry_date: date,
          content: text,
          hours: parsedHours,
        })
        .select(LOG_ENTRY_SELECT)
        .single();
      if (error) throw error;

      setContent("");
      setHours("");
      toast.success("Registrado en la bitácora");
      await onCreated?.(data as unknown as LogEntryRecord);
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudo guardar el registro"));
    } finally {
      setIsSaving(false);
    }
  };

  const busy = isSaving || pending;

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder={placeholder}
        rows={3}
        maxLength={10000}
        autoFocus={autoFocus}
        disabled={busy}
        className="resize-none bg-background/60"
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void submit();
          }
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        {!projectId ? (
          <Select value={selectedProject} onValueChange={setSelectedProject} disabled={busy}>
            <SelectTrigger className="h-9 w-full sm:w-[220px]">
              <SelectValue placeholder={loadingProjects ? "Cargando proyectos..." : "Proyecto"} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PROJECT}>Sin proyecto (general)</SelectItem>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.name}
                  {project.clientAlias ? (
                    <span className="text-muted-foreground"> · {project.clientAlias}</span>
                  ) : null}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Input
          type="text"
          inputMode="decimal"
          value={hours}
          onChange={(event) => setHours(event.target.value)}
          placeholder="Horas"
          aria-label="Horas"
          disabled={busy}
          className="h-9 w-[90px]"
        />
        <Input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          aria-label="Fecha"
          disabled={busy}
          className="h-9 w-[150px]"
          required
        />
        <Button type="submit" loading={busy} className="ml-auto">
          {!busy ? <Send /> : null}
          {isSaving ? "Guardando..." : pending ? "Actualizando..." : "Registrar"}
        </Button>
      </div>
      <p className="hidden text-xs text-muted-foreground sm:block">
        Tip: <kbd className="rounded border bg-muted px-1">Ctrl</kbd> +{" "}
        <kbd className="rounded border bg-muted px-1">Enter</kbd> para guardar rápido.
      </p>
    </form>
  );
}
