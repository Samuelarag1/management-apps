"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";

export interface ProjectOption {
  id: string;
  name: string;
  status: string;
  clientAlias: string | null;
}

/** Lista de proyectos para selects (activos primero). */
export function useProjectOptions(enabled = true) {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setIsLoading(true);
    const supabase = createClient();
    supabase
      .from("projects")
      .select("id, name, status, clients(alias)")
      .order("name")
      .then(({ data }) => {
        if (cancelled) return;
        type Raw = { id: string; name: string; status: string; clients: { alias: string } | null };
        const list = ((data ?? []) as unknown as Raw[]).map((p) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          clientAlias: p.clients?.alias ?? null,
        }));
        list.sort((a, b) => Number(b.status === "activo") - Number(a.status === "activo"));
        setProjects(list);
        setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { projects, isLoading };
}
