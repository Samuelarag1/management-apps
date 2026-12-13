import { toast } from "sonner";

interface FeedbackMessages {
  /** Texto mientras la acción está en curso (toast con spinner). */
  loading: string;
  success: string;
  error: string;
}

/**
 * Ejecuta una acción mostrando un toast con spinner mientras dura,
 * y lo reemplaza por éxito o error al terminar.
 * Devuelve el resultado, o `undefined` si falló.
 */
export async function runWithFeedback<T>(
  action: () => Promise<T>,
  messages: FeedbackMessages
): Promise<T | undefined> {
  const id = toast.loading(messages.loading);
  try {
    const result = await action();
    toast.success(messages.success, { id });
    return result;
  } catch (error) {
    toast.error(getErrorMessage(error, messages.error), { id });
    return undefined;
  }
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }
  return fallback;
}
