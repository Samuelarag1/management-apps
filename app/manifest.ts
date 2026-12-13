import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Administra",
    short_name: "Administra",
    description: "Gestión de proyectos, clientes y mantenimientos freelance",
    start_url: "/",
    display: "standalone",
    background_color: "#0c0813",
    theme_color: "#0c0813",
    orientation: "portrait",
    categories: ["productivity", "business"],
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "Hoy", url: "/", description: "Resumen del día" },
      { name: "Bitácora", url: "/log", description: "Registrar lo que hiciste" },
      { name: "Proyectos", url: "/projects", description: "Ver todos los proyectos" },
    ],
    related_applications: [],
    prefer_related_applications: false,
  };
}
