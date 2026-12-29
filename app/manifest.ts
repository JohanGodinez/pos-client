import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TPV · Punto de venta e inventario",
    short_name: "TPV",
    description:
      "Sistema de punto de venta, caja e inventario con soporte sin conexión.",
    start_url: "/caja",
    display: "standalone",
    background_color: "#F5F6F7",
    theme_color: "#155EEF",
    lang: "es",
  };
}
