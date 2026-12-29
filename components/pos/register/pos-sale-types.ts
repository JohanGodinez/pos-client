import type { PaymentMethod, SellableVariantEntry } from "@/lib/api/sales"
import {
  addDecimals,
  compareDecimals,
  computeDiscountAmountFromPercent,
  exceedsDiscountPercentLimit,
  formatPercentString,
  normalizeDecimalString,
  validateDecimal,
  validateDiscountPercent,
} from "@/lib/decimal"
import { formatMoney } from "@/lib/format"

export type DiscountInputMode = "amount" | "percent"

/** Borrador de descuento en monto (`C$`) o porcentaje (`%`). */
export interface DiscountDraft {
  mode: DiscountInputMode
  value: string
}

export const EMPTY_DISCOUNT_DRAFT: DiscountDraft = {
  mode: "amount",
  value: "",
}

export interface ResolvedDiscount {
  /** Importe monetario normalizado a 2 decimales (`"0.00"` si vacío/inválido). */
  amount: string
  /** Mensaje de error de formato, tope o límite de rol (`null` si es válido). */
  error: string | null
  exceedsBase: boolean
  exceedsLimit: boolean
}

/** Línea de venta dentro del carrito en memoria de la caja. */
export interface CartLine {
  entry: SellableVariantEntry
  /** Cantidad decimal `numeric(12, 3)` siempre como cadena. */
  quantity: string
  /** Descuento monetario `numeric(12, 2)` siempre como cadena. */
  discountAmount: string
  /** Borrador editable del descuento para preservar el modo (`C$` o `%`). */
  discountDraft: DiscountDraft
}

/** Pago añadido al borrador de cobro antes de enviarlo a `POST /sales`. */
export interface CheckoutPaymentDraft {
  id: string
  method: PaymentMethod
  amount: string
  tendered?: string
  reference?: string
}

/**
 * Resuelve y valida un descuento de línea en monto o porcentaje contra el
 * importe bruto de la línea y el porcentaje máximo permitido para el rol.
 */
export function resolveLineDiscount(
  draft: DiscountDraft,
  grossAmount: string,
  maxPercent: string,
): ResolvedDiscount {
  const raw = draft.value.trim()
  if (raw === "") {
    return { amount: "0.00", error: null, exceedsBase: false, exceedsLimit: false }
  }

  if (draft.mode === "percent") {
    const formatError = validateDiscountPercent(raw)
    if (formatError !== null) {
      return { amount: "0.00", error: formatError, exceedsBase: false, exceedsLimit: false }
    }
    const percent = normalizeDecimalString(raw)
    const amount = computeDiscountAmountFromPercent(grossAmount, percent)
    const exceedsBase = compareDecimals(amount, grossAmount) > 0
    if (exceedsBase) {
      return {
        amount,
        error: `El descuento no puede superar el importe de la línea (${formatMoney(grossAmount)}).`,
        exceedsBase: true,
        exceedsLimit: false,
      }
    }
    const exceedsLimit =
      compareDecimals(percent, maxPercent) > 0 ||
      exceedsDiscountPercentLimit(amount, grossAmount, maxPercent)
    if (exceedsLimit) {
      return {
        amount,
        error: `Supera el máximo permitido para tu rol (${formatPercentString(maxPercent)}).`,
        exceedsBase: false,
        exceedsLimit: true,
      }
    }
    return { amount, error: null, exceedsBase: false, exceedsLimit: false }
  }

  const formatError = validateDecimal(raw, "amount")
  if (formatError !== null) {
    return { amount: "0.00", error: formatError, exceedsBase: false, exceedsLimit: false }
  }
  const amount = normalizeDecimalString(raw)
  const exceedsBase = compareDecimals(amount, grossAmount) > 0
  if (exceedsBase) {
    return {
      amount,
      error: `El descuento no puede superar el importe de la línea (${formatMoney(grossAmount)}).`,
      exceedsBase: true,
      exceedsLimit: false,
    }
  }
  const exceedsLimit = exceedsDiscountPercentLimit(amount, grossAmount, maxPercent)
  if (exceedsLimit) {
    return {
      amount,
      error: `Supera el máximo permitido para tu rol (${formatPercentString(maxPercent)}).`,
      exceedsBase: false,
      exceedsLimit: true,
    }
  }
  return { amount, error: null, exceedsBase: false, exceedsLimit: false }
}

/**
 * Resuelve y valida un descuento global al ticket contra el subtotal neto
 * (para no superar el tope de la API) y valida el descuento combinado (líneas +
 * ticket) contra el subtotal bruto y el límite máximo del rol.
 */
export function resolveTicketDiscount(
  draft: DiscountDraft,
  grossSubtotal: string,
  lineDiscountTotal: string,
  netSubtotal: string,
  maxPercent: string,
): ResolvedDiscount {
  const raw = draft.value.trim()
  let amount = "0.00"
  let percentError = false

  if (raw !== "") {
    if (draft.mode === "percent") {
      const formatError = validateDiscountPercent(raw)
      if (formatError !== null) {
        return { amount: "0.00", error: formatError, exceedsBase: false, exceedsLimit: false }
      }
      const percent = normalizeDecimalString(raw)
      amount = computeDiscountAmountFromPercent(netSubtotal, percent)
      percentError = compareDecimals(percent, maxPercent) > 0
    } else {
      const formatError = validateDecimal(raw, "amount")
      if (formatError !== null) {
        return { amount: "0.00", error: formatError, exceedsBase: false, exceedsLimit: false }
      }
      amount = normalizeDecimalString(raw)
    }

    if (compareDecimals(amount, netSubtotal) > 0) {
      return {
        amount,
        error: `El descuento del ticket no puede superar el subtotal neto (${formatMoney(netSubtotal)}).`,
        exceedsBase: true,
        exceedsLimit: false,
      }
    }
  }

  const combinedDiscount = addDecimals(lineDiscountTotal, amount)
  const exceedsCombinedLimit =
    (compareDecimals(combinedDiscount, "0") > 0 &&
      exceedsDiscountPercentLimit(combinedDiscount, grossSubtotal, maxPercent)) ||
    percentError

  if (exceedsCombinedLimit && raw !== "") {
    const maxLabel = formatPercentString(maxPercent)
    const hasLineDiscounts = compareDecimals(lineDiscountTotal, "0") > 0
    return {
      amount,
      error: hasLineDiscounts
        ? `El descuento total (líneas + ticket) supera el máximo de tu rol (${maxLabel}).`
        : `El descuento del ticket supera el máximo de tu rol (${maxLabel}).`,
      exceedsBase: false,
      exceedsLimit: true,
    }
  }

  return { amount, error: null, exceedsBase: false, exceedsLimit: false }
}
