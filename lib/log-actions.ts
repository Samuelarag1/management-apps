"use client";

import { createClient } from "@/lib/supabase/client";
import { runWithFeedback } from "@/lib/feedback";

export async function deleteLogEntry(id: string): Promise<boolean> {
  const result = await runWithFeedback(
    async () => {
      const supabase = createClient();
      const { error } = await supabase.from("log_entries").delete().eq("id", id);
      if (error) throw error;
      return true;
    },
    { loading: "Eliminando registro...", success: "Registro eliminado", error: "No se pudo eliminar" }
  );
  return result === true;
}
