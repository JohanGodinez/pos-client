/**
 * Configuración del negocio para el cliente.
 *
 * `locale`, `currency` y `timeZone` son provisionales: el país (y con él la
 * moneda, la zona horaria y las obligaciones de facturación) sigue pendiente de
 * decidir en `PLAN.md`.
 * Cuando se cierre esa decisión solo hay que cambiar estos valores; los
 * formateadores de `lib/format.ts` los toman como única fuente.
 */
export const businessConfig: {
  name: string;
  locale: string;
  currency: string;
  timeZone: string;
} = {
  name: "Mi negocio",
  locale: "es-ES",
  currency: "EUR",
  timeZone: "Europe/Madrid",
};
