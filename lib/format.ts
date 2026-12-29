import { businessConfig } from "./config";

/**
 * Formateadores de datos para la interfaz (ver `DESIGN.md`, sección 8).
 *
 * El backend entrega los importes como cadenas decimales: aquí solo se
 * formatean, no se recalculan con `number`.
 */

const EMPTY_VALUE = "—";
/** Signo menos tipográfico (U+2212), no el guion ASCII. */
const MINUS_SIGN = "\u2212";
/** Decimal simple: dígitos con punto opcional. No admite `1e3`, `0x10` ni `Infinity`. */
const DECIMAL_PATTERN = /^[+-]?\d+(\.\d+)?$/;

const moneyFormatter = new Intl.NumberFormat(businessConfig.locale, {
  style: "currency",
  currency: businessConfig.currency,
  currencyDisplay: "symbol",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateTimeFormatter = new Intl.DateTimeFormat(businessConfig.locale, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: businessConfig.timeZone,
});

/**
 * Normaliza a cadena decimal. Los números se convierten con `toFixed(2)` solo
 * para poder formatearlos; no se hace ninguna aritmética con ellos.
 */
function toDecimalString(value: string | number): string | null {
  const raw = typeof value === "number" ? value.toFixed(2) : value.trim();
  return DECIMAL_PATTERN.test(raw) ? raw : null;
}

function toFiniteNumber(value: string | number): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? numeric : null;
}

/**
 * Importe con símbolo de moneda delante, 2 decimales y separador de miles
 * según el locale del negocio.
 *
 * @param options.showSign Antepone "+" o "−" (U+2212) según el signo. El cero
 * se muestra sin signo y el importe se formatea siempre en positivo para no
 * duplicar el signo que ya pone `Intl`.
 */
export function formatMoney(
  amount: string | number,
  options?: { showSign?: boolean },
): string {
  const decimal = toDecimalString(amount);
  if (decimal === null) {
    return EMPTY_VALUE;
  }

  const numeric = Number(decimal);
  if (!Number.isFinite(numeric)) {
    return EMPTY_VALUE;
  }

  if (options?.showSign === true) {
    const sign = numeric < 0 ? MINUS_SIGN : numeric > 0 ? "+" : "";
    const magnitude = decimal.replace(/^[+-]/, "");
    return `${sign}${moneyFormatter.format(Number(magnitude))}`;
  }

  if (numeric === 0) {
    return moneyFormatter.format(0);
  }

  return moneyFormatter.format(numeric);
}

/**
 * Cantidad con separador de miles del locale y como máximo `decimals`
 * decimales. Si el valor no es numérico devuelve "—".
 */
export function formatQuantity(value: string | number, decimals = 0): string {
  const numeric = toFiniteNumber(value);
  if (numeric === null) {
    return EMPTY_VALUE;
  }

  return new Intl.NumberFormat(businessConfig.locale, {
    maximumFractionDigits: decimals,
  }).format(numeric);
}

/**
 * Fecha ISO 8601 del backend a `dd/mm/yyyy hh:mm` en la zona horaria del
 * negocio, para que el resultado no dependa de la del proceso ni del navegador.
 * Se ensambla con las partes de `Intl.DateTimeFormat` para no depender del
 * separador que cada locale pone entre fecha y hora.
 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return EMPTY_VALUE;
  }

  const parts = dateTimeFormatter.formatToParts(date);
  const part = (type: "day" | "month" | "year" | "hour" | "minute"): string =>
    parts.find((item) => item.type === type)?.value ?? "";

  // Con `hour12: false` algunas implementaciones devuelven "24" a medianoche.
  const hour = part("hour") === "24" ? "00" : part("hour");

  return `${part("day")}/${part("month")}/${part("year")} ${hour}:${part("minute")}`;
}
