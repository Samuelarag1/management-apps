"use client";

import { createClient } from "@/lib/supabase/client";
import { runWithFeedback } from "@/lib/feedback";
import type { LogEntryRecord } from "@/types/entities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatHours } from "@/utils/numberUtils";
import { Check, Clock, Loader2, Pencil, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LOG_ENTRY_SELECT } from "./log-entry-form";

interface LogEntryItemProps {
  entry: LogEntryRecord;
  showProject?: boolean;
  onUpdated: (entry: LogEntryRecord) => void;
  /** Debe pedir confirmación; devuelve true si se eliminó. */
  onDelete: (entry: LogEntryRecord) => Promise<boolean>;
}

export function LogEntryItem({ entry, showProject = true, onUpdated, onDelete }: LogEntryItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [content, setContent] = useState(entry.content);
  const [hours, setHours] = useState(entry.hours != null ? String(entry.hours) : "");
  const [date, setDate] = useState(entry.entry_date);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const save = async () => {
    const parsedHours = hours ? Number(hours.replace(",", ".")) : null;
    if (!content.trim()) return;
    setIsSaving(true);
    const updated = await runWithFeedback(
      async () => {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("log_entries")
          .update({ content: content.trim(), hours: parsedHours, entry_date: date })
          .eq("id", entry.id)
          .select(LOG_ENTRY_SELECT)
          .single();
        if (error) throw error;
        return data as unknown as LogEntryRecord;
      },
      { loading: "Guardando cambios...", success: "Registro actualizado", error: "No se pudo actualizar" }
    );
    setIsSaving(false);
    if (updated) {
      onUpdated(updated);
      setIsEditing(false);
    }
  };

  const remove = async () => {
    setIsDeleting(true);
    const deleted = await onDelete(entry);
    if (!deleted) setIsDeleting(false);
  };

  if (isEditing) {
    return (
      <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
        <Textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          rows={3}
          maxLength={10000}
          autoFocus
          disabled={isSaving}
          className="resize-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={hours}
            onChange={(event) => setHours(event.target.value)}
            inputMode="decimal"
            placeholder="Horas"
            className="h-8 w-[90px]"
            disabled={isSaving}
          />
          <Input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="h-8 w-[150px]"
            disabled={isSaving}
          />
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)} disabled={isSaving}>
              <X /> Cancelar
            </Button>
            <Button size="sm" onClick={save} loading={isSaving}>
              {!isSaving ? <Check /> : null} Guardar
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group flex gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-accent/40 ${
        isDeleting ? "pointer-events-none opacity-50" : ""
      }`}
    >
      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{entry.content}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {showProject ? (
            entry.projects ? (
              <Link
                href={`/projects/${entry.projects.id}`}
                className="font-medium text-primary/90 hover:underline"
              >
                {entry.projects.name}
              </Link>
            ) : (
              <span>General</span>
            )
          ) : null}
          {entry.hours != null ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatHours(entry.hours)}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-start gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setIsEditing(true)}>
          <Pencil className="h-3.5 w-3.5" />
          <span className="sr-only">Editar</span>
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 text-muted-foreground hover:text-destructive"
          onClick={remove}
          disabled={isDeleting}
        >
          {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          <span className="sr-only">Eliminar</span>
        </Button>
      </div>
    </div>
  );
}
