"use client";

import { useEffect } from "react";

/** Registra el service worker mínimo (solo en producción). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Sin service worker la app funciona igual; solo no se puede instalar.
    });
  }, []);
  return null;
}
