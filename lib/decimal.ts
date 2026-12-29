/**
 * Utilidades para las cadenas decimales que intercambia el cliente con
 * `pos-api`. Nunca se convierte a `number`: toda validación, normalización y
 * aritmética monetaria opera sobre texto y `BigInt` con redondeo HALF_UP
 * equivalente a `decimal.js` en la API (ver `DESIGN.md`, sección 8).
 *
 * Los patrones son los mismos que valida la API:
 * - importes: `^\d{1,10}(\.\d{1,2})?$`
 * - impuesto: `^\d{1,3}(\.\d{1,2})?$`
 * - cantidad: `^\d{1,9}(\.\d{1,3})?$` (estrictamente mayor que cero)
 */

export type DecimalKind = "amount" | "taxRate";

const INTEGER_PATTERN = /^\d+$/;
const SIGNED_DECIMAL_PATTERN = /^([+-])?(\d+)(?:\.(\d+))?$/;
const QUANTITY_PATTERN = /^\d{1,9}(\.\d{1,3})?$/;
const MAX_DECIMALS = 2;
const QUANTITY_DECIMALS = 3;

const BIGINT_ZERO = BigInt(0);
const BIGINT_ONE = BigInt(1);
const BIGINT_TWO = BigInt(2);
const BIGINT_TEN = BigInt(10);

const KIND: Record<
  DecimalKind,
  { maxIntegerDigits: number; label: string; example: string }
> = {
  amount: { maxIntegerDigits: 10, label: "importe", example: "12.50" },
  taxRate: { maxIntegerDigits: 3, label: "porcentaje", example: "21.00" },
};

interface ScaledDecimal {
  value: bigint;
  scale: number;
}

function pow10(exponent: number): bigint {
  let result = BIGINT_ONE;
  for (let i = 0; i < exponent; i += 1) {
    result = result * BIGINT_TEN;
  }
  return result;
}

function parseScaledDecimal(raw: string): ScaledDecimal {
  const trimmed = raw.trim();
  const match = SIGNED_DECIMAL_PATTERN.exec(trimmed);
  if (match === null) {
    throw new Error(`Valor decimal no válido: "${raw}".`);
  }

  const sign = match[1] === "-" ? -BIGINT_ONE : BIGINT_ONE;
  const integerPart = match[2];
  const fractionPart = match[3] ?? "";
  const combined = BigInt(`${integerPart}${fractionPart}`);

  return {
    value: combined === BIGINT_ZERO ? BIGINT_ZERO : sign * combined,
    scale: fractionPart.length,
  };
}

function rescaleHalfUp(
  value: bigint,
  fromScale: number,
  toScale: number,
): bigint {
  if (fromScale === toScale) {
    return value;
  }
  if (fromScale < toScale) {
    return value * pow10(toScale - fromScale);
  }

  const isNegative = value < BIGINT_ZERO;
  const magnitude = isNegative ? -value : value;
  const divisor = pow10(fromScale - toScale);
  const quotient = magnitude / divisor;
  const remainder = magnitude % divisor;
  const rounded =
    remainder * BIGINT_TWO >= divisor ? quotient + BIGINT_ONE : quotient;

  return isNegative ? -rounded : rounded;
}

function formatScaled(value: bigint, scale: number): string {
  const isNegative = value < BIGINT_ZERO;
  const magnitude = isNegative ? -value : value;
  const prefix = isNegative && magnitude > BIGINT_ZERO ? "-" : "";
  const digits = magnitude.toString();

  if (scale === 0) {
    return `${prefix}${digits}`;
  }

  const padded = digits.padStart(scale + 1, "0");
  const splitIndex = padded.length - scale;
  return `${prefix}${padded.slice(0, splitIndex)}.${padded.slice(splitIndex)}`;
}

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
 * Valida un importe monetario obligatorio y estrictamente mayor que cero
 * (`numeric(12, 2)`), sin usar `number`.
 */
export function validatePositiveAmount(value: string): string | null {
  const raw = value.trim();
  if (raw === "") {
    return "Introduce un importe mayor que cero.";
  }

  const formatError = validateDecimal(raw, "amount");
  if (formatError !== null) {
    return formatError;
  }

  if (compareDecimals(raw, "0") <= 0) {
    return "El importe debe ser mayor que cero.";
  }

  return null;
}

/**
 * Valida una cantidad de venta (`numeric(12, 3)`): hasta 9 enteros, hasta 3
 * decimales y estrictamente mayor que cero.
 */
export function validateQuantity(value: string): string | null {
  const raw = value.trim();
  if (raw === "") {
    return "Introduce la cantidad.";
  }

  if (!QUANTITY_PATTERN.test(raw)) {
    return "La cantidad debe ser un decimal positivo con hasta 9 enteros y 3 decimales.";
  }

  if (compareDecimals(raw, "0") <= 0) {
    return "La cantidad debe ser mayor que cero.";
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

/** Normaliza una cantidad ya validada a 3 decimales ("2" → "2.000"). */
export function normalizeQuantityString(value: string): string {
  const raw = value.trim();
  if (raw === "") {
    return "0.000";
  }

  const [integer, fraction] = raw.split(".");
  if (fraction === undefined) {
    return `${integer}.000`;
  }

  return `${integer}.${fraction.padEnd(QUANTITY_DECIMALS, "0")}`;
}

/** Compara dos cadenas decimales exactas sin convertirlas a `number`. */
export function compareDecimals(a: string, b: string): -1 | 0 | 1 {
  const left = parseScaledDecimal(a);
  const right = parseScaledDecimal(b);
  const targetScale = Math.max(left.scale, right.scale);
  const leftValue = rescaleHalfUp(left.value, left.scale, targetScale);
  const rightValue = rescaleHalfUp(right.value, right.scale, targetScale);

  if (leftValue < rightValue) {
    return -1;
  }
  if (leftValue > rightValue) {
    return 1;
  }
  return 0;
}

/** Suma exacta de dos cadenas decimales, formateada con `scale` decimales. */
export function addDecimals(a: string, b: string, scale = MAX_DECIMALS): string {
  const left = parseScaledDecimal(a);
  const right = parseScaledDecimal(b);
  const targetScale = Math.max(left.scale, right.scale, scale);
  const total =
    rescaleHalfUp(left.value, left.scale, targetScale) +
    rescaleHalfUp(right.value, right.scale, targetScale);

  return formatScaled(rescaleHalfUp(total, targetScale, scale), scale);
}

/** Resta exacta `a - b`, formateada con `scale` decimales. */
export function subtractDecimals(
  a: string,
  b: string,
  scale = MAX_DECIMALS,
): string {
  const left = parseScaledDecimal(a);
  const right = parseScaledDecimal(b);
  const targetScale = Math.max(left.scale, right.scale, scale);
  const diff =
    rescaleHalfUp(left.value, left.scale, targetScale) -
    rescaleHalfUp(right.value, right.scale, targetScale);

  return formatScaled(rescaleHalfUp(diff, targetScale, scale), scale);
}

/** Suma exacta de una lista de cadenas decimales. */
export function sumDecimals(
  values: readonly string[],
  scale = MAX_DECIMALS,
): string {
  let acc = BIGINT_ZERO;
  let accScale = scale;

  for (const raw of values) {
    const parsed = parseScaledDecimal(raw);
    if (parsed.scale > accScale) {
      acc = rescaleHalfUp(acc, accScale, parsed.scale);
      accScale = parsed.scale;
    }
    acc = acc + rescaleHalfUp(parsed.value, parsed.scale, accScale);
  }

  return formatScaled(rescaleHalfUp(acc, accScale, scale), scale);
}

/**
 * Divide una cadena decimal exacta entre un entero positivo con redondeo
 * `HALF_UP`, sin convertir el importe a `number`.
 */
export function divideDecimalByInteger(
  dividend: string,
  divisor: number,
  scale = MAX_DECIMALS,
): string {
  if (!Number.isInteger(divisor) || divisor <= 0) {
    throw new Error(`Divisor entero no válido: "${divisor}".`);
  }

  const parsed = parseScaledDecimal(dividend);
  const divisorBig = BigInt(divisor);
  const isNegative = parsed.value < BIGINT_ZERO;
  const magnitude = isNegative ? -parsed.value : parsed.value;

  let scaledNumerator = magnitude;
  let scaledDenominator = divisorBig;
  if (parsed.scale < scale) {
    scaledNumerator = scaledNumerator * pow10(scale - parsed.scale);
  } else if (parsed.scale > scale) {
    scaledDenominator = scaledDenominator * pow10(parsed.scale - scale);
  }

  const quotient = scaledNumerator / scaledDenominator;
  const remainder = scaledNumerator % scaledDenominator;
  const rounded =
    remainder * BIGINT_TWO >= scaledDenominator ? quotient + BIGINT_ONE : quotient;

  return formatScaled(isNegative ? -rounded : rounded, scale);
}

/** Suma 1 unidad exacta a una cadena de cantidad (`numeric(12, 3)`). */
export function incrementQuantityString(value: string): string {
  return addDecimals(value, "1", QUANTITY_DECIMALS);
}

/** Resta 1 unidad exacta a una cadena de cantidad (`numeric(12, 3)`). */
export function decrementQuantityString(value: string): string {
  const next = subtractDecimals(value, "1", QUANTITY_DECIMALS);
  return compareDecimals(next, "0") <= 0 ? "0.000" : next;
}

/**
 * Valida un porcentaje de descuento (`numeric(5, 2)` en rango 0–100), sin
 * usar `number`. Un campo vacío es válido (equivale a 0 %).
 */
export function validateDiscountPercent(value: string): string | null {
  const raw = value.trim();
  if (raw === "") {
    return null;
  }

  const formatError = validateDecimal(raw, "taxRate");
  if (formatError !== null) {
    return formatError;
  }

  if (compareDecimals(raw, "100") > 0) {
    return "El porcentaje de descuento no puede superar el 100%.";
  }

  return null;
}

/**
 * Convierte un porcentaje de descuento a importe monetario (`numeric(12, 2)`)
 * usando `BigInt` con truncamiento hacia abajo (`ROUND_DOWN`), de modo que
 * aplicar exactamente el porcentaje máximo permitido del rol nunca redondee
 * medio centavo por encima y provoque un rechazo `403` en la API.
 */
export function computeDiscountAmountFromPercent(
  baseAmount: string,
  percent: string,
): string {
  const base = parseScaledDecimal(baseAmount);
  const pct = parseScaledDecimal(percent);
  if (base.value <= BIGINT_ZERO || pct.value <= BIGINT_ZERO) {
    return "0.00";
  }

  const numerator = base.value * pct.value;
  const fromScale = base.scale + pct.scale + 2;
  const scaled =
    fromScale <= MAX_DECIMALS
      ? numerator * pow10(MAX_DECIMALS - fromScale)
      : numerator / pow10(fromScale - MAX_DECIMALS);

  return formatScaled(scaled, MAX_DECIMALS);
}

/**
 * Evalúa si `discountAmount` supera `maxPercent` de `baseAmount` mediante
 * multiplicación cruzada exacta en `BigInt`, replicando `assertDiscountLimits`
 * de `pos-api` sin redondeos intermedios.
 */
export function exceedsDiscountPercentLimit(
  discountAmount: string,
  baseAmount: string,
  maxPercent: string,
): boolean {
  const discount = parseScaledDecimal(discountAmount);
  if (discount.value <= BIGINT_ZERO) {
    return false;
  }

  const base = parseScaledDecimal(baseAmount);
  const limit = parseScaledDecimal(maxPercent);
  const lhs =
    discount.value * BigInt(100) * pow10(base.scale + limit.scale);
  const rhs = base.value * limit.value * pow10(discount.scale);

  return lhs > rhs;
}

/**
 * Obtiene el porcentaje máximo permitido para un conjunto de roles usando solo
 * comparación decimal exacta (si hay varios roles, toma el límite más alto).
 */
export function resolveMaxDiscountPercent(
  roles: readonly string[],
  limitsByRole: Readonly<Partial<Record<string, string>>>,
): string {
  let max = "0.00";
  for (const role of roles) {
    const raw = limitsByRole[role];
    if (raw === undefined || validateDecimal(raw, "taxRate") !== null) {
      continue;
    }
    const normalized = normalizeDecimalString(raw);
    if (compareDecimals(normalized, max) > 0) {
      max = normalized;
    }
  }
  return max;
}

/**
 * Formatea una cadena de porcentaje eliminando ceros decimales innecesarios
 * (`"5.00"` → `"5%"`, `"12.50"` → `"12.5%"`) sin convertir a `number`.
 */
export function formatPercentString(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "") {
    return "0%";
  }
  const [integer, fraction] = trimmed.split(".");
  if (fraction === undefined) {
    return `${integer}%`;
  }
  const compact = fraction.replace(/0+$/, "");
  return compact === "" ? `${integer}%` : `${integer}.${compact}%`;
}

export interface SaleLineCalcInput {
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  taxRate: string;
}

export interface SaleLineCalcResult {
  gross: string;
  discountAmount: string;
  taxAmount: string;
  lineTotal: string;
  exceedsGross: boolean;
}

export interface SaleTotalsResult {
  subtotal: string;
  lineDiscountTotal: string;
  ticketDiscountAmount: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  ticketDiscountExceedsNet: boolean;
}

function allocateTicketDiscountScaled(
  netLines: readonly bigint[],
  ticketDiscount: bigint,
): bigint[] {
  const allocations = netLines.map(() => BIGINT_ZERO);
  if (ticketDiscount <= BIGINT_ZERO) {
    return allocations;
  }

  let netSubtotal = BIGINT_ZERO;
  for (const value of netLines) {
    netSubtotal = netSubtotal + value;
  }
  if (netSubtotal <= BIGINT_ZERO) {
    return allocations;
  }

  if (ticketDiscount === netSubtotal) {
    return [...netLines];
  }

  let allocatedSum = BIGINT_ZERO;
  for (let i = 0; i < netLines.length; i += 1) {
    if (netLines[i] <= BIGINT_ZERO) {
      continue;
    }
    const share = (ticketDiscount * netLines[i]) / netSubtotal;
    const bounded = share < netLines[i] ? share : netLines[i];
    allocations[i] = bounded;
    allocatedSum = allocatedSum + bounded;
  }

  let remainder = ticketDiscount - allocatedSum;
  for (let i = netLines.length - 1; i >= 0 && remainder > BIGINT_ZERO; i -= 1) {
    const available = netLines[i] - allocations[i];
    if (available <= BIGINT_ZERO) {
      continue;
    }
    const extra = available < remainder ? available : remainder;
    allocations[i] = allocations[i] + extra;
    remainder = remainder - extra;
  }

  return allocations;
}

/**
 * Calcula los importes de una línea de venta con exactamente la misma fórmula
 * y redondeo `HALF_UP` que `SalesService.computeTotals` en `pos-api`.
 */
export function computeSaleLineAmounts(
  input: SaleLineCalcInput,
): SaleLineCalcResult {
  const quantity = parseScaledDecimal(input.quantity);
  const unitPrice = parseScaledDecimal(input.unitPrice);
  const discount = parseScaledDecimal(input.discountAmount);
  const taxRate = parseScaledDecimal(input.taxRate);

  const grossScaled = rescaleHalfUp(
    unitPrice.value * quantity.value,
    unitPrice.scale + quantity.scale,
    MAX_DECIMALS,
  );
  const discountScaled = rescaleHalfUp(
    discount.value,
    discount.scale,
    MAX_DECIMALS,
  );

  const exceedsGross = discountScaled > grossScaled;
  const taxable = exceedsGross ? BIGINT_ZERO : grossScaled - discountScaled;
  const taxScaled = rescaleHalfUp(
    taxable * taxRate.value,
    MAX_DECIMALS + taxRate.scale + 2,
    MAX_DECIMALS,
  );
  const lineTotalScaled = taxable + taxScaled;

  return {
    gross: formatScaled(grossScaled, MAX_DECIMALS),
    discountAmount: formatScaled(discountScaled, MAX_DECIMALS),
    taxAmount: formatScaled(taxScaled, MAX_DECIMALS),
    lineTotal: formatScaled(lineTotalScaled, MAX_DECIMALS),
    exceedsGross,
  };
}

/**
 * Calcula los totales globales del ticket replicando `SalesService.computeTotals`
 * (incluyendo prorrateo del descuento a nivel de ticket entre las líneas netas
 * positivas antes de calcular impuestos).
 */
export function computeSaleTotals(
  lines: readonly SaleLineCalcInput[],
  ticketDiscountInput = "0.00",
): SaleTotalsResult {
  let subtotal = BIGINT_ZERO;
  let lineDiscountTotal = BIGINT_ZERO;
  let taxTotal = BIGINT_ZERO;
  let total = BIGINT_ZERO;

  const prepared = lines.map((line) => {
    const quantity = parseScaledDecimal(line.quantity);
    const unitPrice = parseScaledDecimal(line.unitPrice);
    const discount = parseScaledDecimal(line.discountAmount);
    const taxRate = parseScaledDecimal(line.taxRate);

    const grossScaled = rescaleHalfUp(
      unitPrice.value * quantity.value,
      unitPrice.scale + quantity.scale,
      MAX_DECIMALS,
    );
    const discountScaled = rescaleHalfUp(
      discount.value,
      discount.scale,
      MAX_DECIMALS,
    );
    const netScaled =
      discountScaled > grossScaled ? BIGINT_ZERO : grossScaled - discountScaled;

    subtotal = subtotal + grossScaled;
    lineDiscountTotal = lineDiscountTotal + discountScaled;

    return { taxRate, netScaled };
  });

  const netSubtotal =
    lineDiscountTotal > subtotal ? BIGINT_ZERO : subtotal - lineDiscountTotal;
  const parsedTicketDiscount = parseScaledDecimal(ticketDiscountInput);
  const ticketDiscountScaled =
    parsedTicketDiscount.value <= BIGINT_ZERO
      ? BIGINT_ZERO
      : rescaleHalfUp(
          parsedTicketDiscount.value,
          parsedTicketDiscount.scale,
          MAX_DECIMALS,
        );
  const ticketDiscountExceedsNet = ticketDiscountScaled > netSubtotal;
  const effectiveTicketDiscount = ticketDiscountExceedsNet
    ? BIGINT_ZERO
    : ticketDiscountScaled;

  const allocated = allocateTicketDiscountScaled(
    prepared.map((item) => item.netScaled),
    effectiveTicketDiscount,
  );

  for (let i = 0; i < prepared.length; i += 1) {
    const item = prepared[i];
    const taxable = item.netScaled - allocated[i];
    const taxScaled = rescaleHalfUp(
      taxable * item.taxRate.value,
      MAX_DECIMALS + item.taxRate.scale + 2,
      MAX_DECIMALS,
    );
    const lineTotalScaled = taxable + taxScaled;

    taxTotal = taxTotal + taxScaled;
    total = total + lineTotalScaled;
  }

  const discountTotal = lineDiscountTotal + ticketDiscountScaled;

  return {
    subtotal: formatScaled(subtotal, MAX_DECIMALS),
    lineDiscountTotal: formatScaled(lineDiscountTotal, MAX_DECIMALS),
    ticketDiscountAmount: formatScaled(ticketDiscountScaled, MAX_DECIMALS),
    discountTotal: formatScaled(discountTotal, MAX_DECIMALS),
    taxTotal: formatScaled(taxTotal, MAX_DECIMALS),
    total: formatScaled(total, MAX_DECIMALS),
    ticketDiscountExceedsNet,
  };
}
