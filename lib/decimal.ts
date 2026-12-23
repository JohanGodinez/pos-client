/**
 * Utilidades para las cadenas decimales que intercambia el cliente con
 * `pos-api`. Nunca se convierte a `number`: solo se valida y se normaliza el
 * texto (ver `DESIGN.md`, sección 8).
 *
 * Los patrones son los mismos que valida la API:
 * - importes: `^\d{1,10}(\.\d{1,2})?$`
 * - impuesto: `^\d{1,3}(\.\d{1,2})?$`
 */

export type DecimalKind = "amount" | "taxRate";

const INTEGER_PATTERN = /^\d+$/;
const MAX_DECIMALS = 2;

const KIND: Record<
  DecimalKind,
  { maxIntegerDigits: number; label: string; example: string }
> = {
  amount: { maxIntegerDigits: 10, label: "importe", example: "12.50" },
  taxRate: { maxIntegerDigits: 3, label: "porcentaje", example: "21.00" },
};

/**
 * Valida una cadena decimal con las mismas reglas que la API.
 *
 * Devuelve `null` cuando el valor es válido y un mensaje en español cuando no
 * lo es. Un campo vacío se considera válido: el formulario envía `"0.00"`.
 * No se recorta ni se trunca nada: un valor con más decimales o más dígitos
 * enteros de los admitidos se rechaza.
 */
export function validateDecimal(
  value: string,
  kind: DecimalKind = "amount",
): string | null {
  const raw = value.trim();
  if (raw === "") {
    return null;
  }

  const { maxIntegerDigits, label, example } = KIND[kind];
  const parts = raw.split(".");
  if (parts.length > 2) {
    return `El ${label} no es válido: usa solo dígitos y un punto decimal (por ejemplo, ${example}).`;
  }

  const [integer, fraction] = parts;
  if (
    !INTEGER_PATTERN.test(integer) ||
    (fraction !== undefined && !INTEGER_PATTERN.test(fraction))
  ) {
    return `El ${label} no es válido: usa solo dígitos y un punto decimal (por ejemplo, ${example}).`;
  }

  if (fraction !== undefined && fraction.length > MAX_DECIMALS) {
    return `El ${label} admite como máximo ${MAX_DECIMALS} decimales.`;
  }

  if (integer.length > maxIntegerDigits) {
    return `El ${label} admite como máximo ${maxIntegerDigits} dígitos enteros.`;
  }

  return null;
}

/**
 * Normaliza un decimal ya validado a 2 decimales ("12" → "12.00",
 * "12.5" → "12.50") manipulando solo la cadena. Un campo vacío vale "0.00".
 * No trunca: si el valor no está validado, hay que rechazarlo antes.
 */
export function normalizeDecimalString(value: string): string {
  const raw = value.trim();
  if (raw === "") {
    return "0.00";
  }

  const [integer, fraction] = raw.split(".");
  if (fraction === undefined) {
    return `${integer}.00`;
  }

  return `${integer}.${fraction.padEnd(2, "0")}`;
}
