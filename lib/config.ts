/**
 * Configuración del negocio para el cliente.
 *
 * Configurado para Nicaragua: córdoba nicaragüense (`NIO` / `C$`),
 * configuración regional `es-NI` y zona horaria `America/Managua`.
 * Los formateadores de `lib/format.ts` toman estos valores como única fuente.
 */
export const businessConfig: {
  name: string;
  locale: string;
  currency: string;
  timeZone: string;
} = {
  name: "Mi negocio",
  locale: "es-NI",
  currency: "NIO",
  timeZone: "America/Managua",
};
