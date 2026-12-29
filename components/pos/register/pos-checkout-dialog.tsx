"use client"

import { useCallback, useState, type ReactNode } from "react"
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  CircleCheck,
  CreditCard,
  Loader2,
  Plus,
  Printer,
  Trash2,
  Wallet,
  WifiOff,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAsyncResource } from "@/hooks/use-async-resource"
import { ApiError, getErrorMessage } from "@/lib/api/client"
import { listCustomers } from "@/lib/api/customers"
import { shortId } from "@/lib/api/inventory"
import {
  createSale,
  type CreateSalePaymentInput,
  type CreateSaleResult,
  type PaymentMethod,
  type SellableVariantEntry,
} from "@/lib/api/sales"
import {
  compareDecimals,
  normalizeDecimalString,
  normalizeQuantityString,
  subtractDecimals,
  sumDecimals,
  validateDecimal,
  validatePositiveAmount,
  type SaleTotalsResult,
} from "@/lib/decimal"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"
import { cn } from "@/lib/utils"
import { FieldError } from "@/components/pos/shared/field-error"
import {
  applyNumericKeypadKey,
  NumericKeypad,
  type NumericKeypadKey,
} from "@/components/pos/shared/numeric-keypad"
import { useOffline } from "@/components/pos/layout/offline-provider"
import type { CartLine, CheckoutPaymentDraft } from "./pos-sale-types"
import type { OfflinePendingSale } from "@/lib/offline/db"
import { SaleReceiptDialog } from "@/components/pos/sales/sale-receipt-dialog"

const PAYMENT_METHODS: ReadonlyArray<{
  id: PaymentMethod
  label: string
  icon: (className: string) => ReactNode
}> = [
  {
    id: "cash",
    label: "Efectivo",
    icon: (className) => <Banknote className={className} aria-hidden="true" />,
  },
  {
    id: "card",
    label: "Tarjeta",
    icon: (className) => (
      <CreditCard className={className} aria-hidden="true" />
    ),
  },
  {
    id: "transfer",
    label: "Transferencia",
    icon: (className) => (
      <ArrowLeftRight className={className} aria-hidden="true" />
    ),
  },
  {
    id: "credit",
    label: "Crédito",
    icon: (className) => <Wallet className={className} aria-hidden="true" />,
  },
]

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  credit: "Crédito",
}

const QUICK_CASH_AMOUNTS: readonly string[] = [
  "10.00",
  "20.00",
  "50.00",
  "100.00",
]

type ActiveKeypadField = "amount" | "tendered"

/**
 * Diálogo de cobro con soporte para pagos simples y mixtos, teclado numérico
 * táctil, pantalla de cambio y envío idempotente (`POST /sales`).
 *
 * Conserva el mismo `clientUuid` entre reintentos si la petición falla.
 */
export function PosCheckoutDialog({
  open,
  onOpenChange,
  cashSessionId,
  clientUuid,
  lines,
  totals,
  variantMap,
  warehouseName,
  onSaleCompleted,
  onStartNewSale,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cashSessionId: string
  clientUuid: string
  lines: readonly CartLine[]
  totals: SaleTotalsResult
  variantMap: ReadonlyMap<string, SellableVariantEntry>
  warehouseName?: string
  onSaleCompleted: (result: CreateSaleResult) => void
  onStartNewSale: () => void
}) {
  const total = totals.total
  const hasLineDiscounts = compareDecimals(totals.lineDiscountTotal, "0") > 0
  const hasTicketDiscount =
    compareDecimals(totals.ticketDiscountAmount, "0") > 0

  const [method, setMethod] = useState<PaymentMethod>("cash")
  const [payments, setPayments] = useState<CheckoutPaymentDraft[]>([])
  const [draftAmount, setDraftAmount] = useState(total)
  const [draftTendered, setDraftTendered] = useState("")
  const [draftReference, setDraftReference] = useState("")
  const { isOnline, enqueueOfflineSale } = useOffline()
  const [notes, setNotes] = useState("")
  const [customerId, setCustomerId] = useState("")
  const [offlineQueued, setOfflineQueued] = useState<OfflinePendingSale | null>(
    null,
  )
  const fetchActiveCustomers = useCallback(
    (signal: AbortSignal) =>
      open ? listCustomers({ active: true, limit: 200 }, signal) : Promise.resolve([]),
    [open],
  )
  const customersResource = useAsyncResource(
    `checkout-customers|${open}`,
    fetchActiveCustomers,
  )
  const [activeField, setActiveField] = useState<ActiveKeypadField>("tendered")
  const [draftError, setDraftError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitStatusCode, setSubmitStatusCode] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [completed, setCompleted] = useState<CreateSaleResult | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [paymentCounter, setPaymentCounter] = useState(0)

  const paidTotal = sumDecimals(payments.map((item) => item.amount))
  const remaining = subtractDecimals(total, paidTotal)
  const hasRemaining = compareDecimals(remaining, "0") > 0

  function buildPaymentFromDraft(): {
    payment: CreateSalePaymentInput | null
    error: string | null
  } {
    const trimmedAmount = draftAmount.trim()
    const amountError =
      compareDecimals(total, "0") === 0
        ? validateDecimal(trimmedAmount, "amount")
        : validatePositiveAmount(trimmedAmount)
    if (amountError !== null) {
      return { payment: null, error: amountError }
    }

    const normalizedAmount = normalizeDecimalString(trimmedAmount)
    if (compareDecimals(normalizedAmount, remaining) > 0) {
      return {
        payment: null,
        error: `El importe no puede superar el pendiente (${formatMoney(remaining)}).`,
      }
    }

    if (method === "cash") {
      const trimmedTendered = draftTendered.trim()
      if (trimmedTendered !== "") {
        const tenderedError = validateDecimal(trimmedTendered, "amount")
        if (tenderedError !== null) {
          return { payment: null, error: tenderedError }
        }
        const normalizedTendered = normalizeDecimalString(trimmedTendered)
        if (compareDecimals(normalizedTendered, normalizedAmount) < 0) {
          return {
            payment: null,
            error: "El efectivo entregado no puede ser menor que el importe a cobrar.",
          }
        }
        return {
          payment: {
            method,
            amount: normalizedAmount,
            tendered: normalizedTendered,
          },
          error: null,
        }
      }
      return { payment: { method, amount: normalizedAmount }, error: null }
    }

    const trimmedRef = draftReference.trim()
    if (trimmedRef.length > 120) {
      return {
        payment: null,
        error: "La referencia admite como máximo 120 caracteres.",
      }
    }

    return {
      payment: {
        method,
        amount: normalizedAmount,
        ...(trimmedRef !== "" ? { reference: trimmedRef } : {}),
      },
      error: null,
    }
  }

  function handleSelectMethod(nextMethod: PaymentMethod) {
    setMethod(nextMethod)
    setDraftError(null)
    if (nextMethod === "cash") {
      setActiveField("tendered")
      setDraftReference("")
    } else {
      setActiveField("amount")
      setDraftTendered("")
    }
    if (hasRemaining) {
      setDraftAmount(remaining)
    }
  }

  function handleAddPayment() {
    const result = buildPaymentFromDraft()
    if (result.payment === null) {
      setDraftError(result.error)
      return
    }

    const nextPayments: CheckoutPaymentDraft[] = [
      ...payments,
      {
        id: `pay-${paymentCounter + 1}`,
        ...result.payment,
      },
    ]
    const nextPaid = sumDecimals(nextPayments.map((item) => item.amount))
    const nextRemaining = subtractDecimals(total, nextPaid)

    setPaymentCounter((current) => current + 1)
    setPayments(nextPayments)
    setDraftAmount(
      compareDecimals(nextRemaining, "0") > 0 ? nextRemaining : "0.00",
    )
    setDraftTendered("")
    setDraftReference("")
    setDraftError(null)
    setSubmitError(null)
    setSubmitStatusCode(null)
  }

  function handleRemovePayment(id: string) {
    const nextPayments = payments.filter((item) => item.id !== id)
    const nextPaid = sumDecimals(nextPayments.map((item) => item.amount))
    const nextRemaining = subtractDecimals(total, nextPaid)

    setPayments(nextPayments)
    setDraftAmount(
      compareDecimals(nextRemaining, "0") > 0 ? nextRemaining : "0.00",
    )
    setDraftError(null)
    setSubmitError(null)
    setSubmitStatusCode(null)
  }

  function handleKeypadPress(key: NumericKeypadKey) {
    setDraftError(null)
    if (method === "cash" && activeField === "tendered") {
      setDraftTendered((current) =>
        applyNumericKeypadKey(current, key, 10, 2),
      )
      return
    }
    setDraftAmount((current) => applyNumericKeypadKey(current, key, 10, 2))
  }

  function handleQuickAmount(value: string) {
    setDraftError(null)
    if (method === "cash") {
      setDraftTendered(value)
      return
    }
    setDraftAmount(value)
  }

  // Cálculo en vivo de cambio y efectivo recibido (sin `number`).
  const draftAmountValid =
    draftAmount.trim() !== "" &&
    validateDecimal(draftAmount, "amount") === null
  const draftTenderedValid =
    draftTendered.trim() !== "" &&
    validateDecimal(draftTendered, "amount") === null

  const draftCashChange =
    method === "cash" &&
    draftAmountValid &&
    draftTenderedValid &&
    compareDecimals(
      normalizeDecimalString(draftTendered),
      normalizeDecimalString(draftAmount),
    ) >= 0
      ? subtractDecimals(
          normalizeDecimalString(draftTendered),
          normalizeDecimalString(draftAmount),
        )
      : null

  const addedCashChanges = payments
    .filter((item) => item.method === "cash" && item.tendered !== undefined)
    .map((item) => subtractDecimals(item.tendered ?? item.amount, item.amount))
  const totalAddedChange = sumDecimals(addedCashChanges)

  const previewChange =
    payments.length === 0
      ? draftCashChange
      : compareDecimals(totalAddedChange, "0") > 0
        ? totalAddedChange
        : null

  const previewTendered =
    payments.length === 0 && method === "cash" && draftTenderedValid
      ? normalizeDecimalString(draftTendered)
      : null

  async function handleConfirm() {
    if (submitting) {
      return
    }

    setDraftError(null)
    setSubmitError(null)
    setSubmitStatusCode(null)

    let finalPayments: CreateSalePaymentInput[]
    if (payments.length === 0) {
      const result = buildPaymentFromDraft()
      if (result.payment === null) {
        setDraftError(result.error)
        return
      }
      if (compareDecimals(result.payment.amount, total) !== 0) {
        setDraftError(
          `El importe no cubre el total (${formatMoney(total)}). Añade el pago parcial para completar con otro método.`,
        )
        return
      }
      finalPayments = [result.payment]
    } else {
      if (compareDecimals(remaining, "0") !== 0) {
        setDraftError(
          `Queda ${formatMoney(remaining)} pendiente por cubrir. Añade otro pago antes de confirmar.`,
        )
        return
      }
      finalPayments = payments.map((item) => ({
        method: item.method,
        amount: item.amount,
        ...(item.tendered !== undefined ? { tendered: item.tendered } : {}),
        ...(item.reference !== undefined ? { reference: item.reference } : {}),
      }))
    }

    const trimmedNotes = notes.trim()
    const salePayload = {
      clientUuid,
      cashSessionId,
      ...(customerId !== "" ? { customerId } : {}),
      lines: lines.map((line) => ({
        variantId: line.entry.variantId,
        quantity: normalizeQuantityString(line.quantity),
        unitPrice: normalizeDecimalString(line.entry.price),
        discountAmount: normalizeDecimalString(line.discountAmount),
        taxRate: normalizeDecimalString(line.entry.taxRate),
      })),
      payments: finalPayments,
      discountAmount: normalizeDecimalString(totals.ticketDiscountAmount),
      ...(trimmedNotes !== "" ? { notes: trimmedNotes } : {}),
    }

    setSubmitting(true)
    try {
      if (!isOnline) {
        const queued = await enqueueOfflineSale({
          payload: { ...salePayload, offlineSynced: true },
          total: totals.total,
          lineCount: lines.length,
          warehouseName: warehouseName ?? "Caja local",
        })
        setOfflineQueued(queued)
        return
      }

      const result = await createSale(salePayload)
      setCompleted(result)
      onSaleCompleted(result)
    } catch (error) {
      const isNetworkErr =
        error instanceof TypeError ||
        (error instanceof ApiError && error.statusCode === 0)
      if (isNetworkErr) {
        const queued = await enqueueOfflineSale({
          payload: { ...salePayload, offlineSynced: true },
          total: totals.total,
          lineCount: lines.length,
          warehouseName: warehouseName ?? "Caja local",
        })
        setOfflineQueued(queued)
        return
      }
      setSubmitStatusCode(error instanceof ApiError ? error.statusCode : null)
      setSubmitError(getErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (offlineQueued !== null) {
    return (
      <Dialog
        open={open}
        onOpenChange={() => onStartNewSale()}
        disablePointerDismissal
      >
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <WifiOff className="size-6 text-warning" aria-hidden="true" />
              Venta guardada sin conexión
            </DialogTitle>
            <DialogDescription className="font-mono">
              UUID {shortId(offlineQueued.clientUuid)} ·{" "}
              {formatDateTime(offlineQueued.queuedAt)}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3">
            <Badge variant="warning" className="w-fit">
              <AlertTriangle aria-hidden="true" />
              Pendiente de sincronizar
            </Badge>
            <p className="text-sm text-text-secondary">
              La venta por{" "}
              <strong className="text-foreground tabular-nums">
                {formatMoney(offlineQueued.total)}
              </strong>{" "}
              se guardó en este dispositivo y se enviará automáticamente al
              recuperar conexión sin duplicarse.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={onStartNewSale}
            >
              Nueva venta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  if (completed !== null) {
    const { sale, replayed } = completed
    const saleHasLineDiscount = compareDecimals(sale.lineDiscountTotal, "0") > 0
    const saleHasTicketDiscount =
      compareDecimals(sale.ticketDiscountAmount, "0") > 0
    const saleHasDiscount = compareDecimals(sale.discountTotal, "0") > 0
    const saleChangeTotal = sumDecimals(
      sale.payments
        .filter((item) => item.changeAmount !== null)
        .map((item) => item.changeAmount ?? "0.00"),
    )

    return (
      <>
        <Dialog open={open} onOpenChange={() => onStartNewSale()} disablePointerDismissal>
          <DialogContent size="md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CircleCheck className="size-6 text-success" aria-hidden="true" />
                Venta completada
              </DialogTitle>
              <DialogDescription className="font-mono">
                Folio {shortId(sale.id)} · {formatDateTime(sale.createdAt)}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">
                <CircleCheck aria-hidden="true" />
                Guardada
              </Badge>
              {replayed ? (
                <Badge variant="neutral">Reintento idempotente</Badge>
              ) : null}
              {sale.needsReview ? (
                <Badge variant="warning">
                  <AlertTriangle aria-hidden="true" />
                  Pendiente de revisión
                </Badge>
              ) : null}
            </div>

            {compareDecimals(saleChangeTotal, "0") > 0 ? (
              <div className="flex flex-col items-center gap-1 rounded-lg border border-success-border bg-success-tint p-6 text-center">
                <span className="text-base leading-6 text-text-secondary">
                  Cambio a entregar
                </span>
                <span className="text-[32px] leading-10 font-bold text-success tabular-nums">
                  {formatMoney(saleChangeTotal)}
                </span>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted p-4">
              <span className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                Artículos ({sale.lines.length})
              </span>
              <ul className="flex flex-col gap-2 text-sm leading-5">
                {sale.lines.map((line) => {
                  const entry = variantMap.get(line.variantId)
                  const lineHasDiscount =
                    compareDecimals(line.discountAmount, "0") > 0
                  return (
                    <li key={line.id} className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-foreground">
                          <span className="tabular-nums">
                            {formatQuantity(line.quantity, 3)}
                          </span>{" "}
                          ×{" "}
                          {entry
                            ? `${entry.productName} (${entry.variantName})`
                            : shortId(line.variantId)}
                        </span>
                        <span className="amount font-semibold text-foreground">
                          {formatMoney(line.lineTotal)}
                        </span>
                      </div>
                      {lineHasDiscount ? (
                        <div className="flex justify-between gap-2 text-xs leading-4 text-text-secondary">
                          <span>Desc. línea</span>
                          <span className="amount">
                            {formatMoney(`-${line.discountAmount}`, {
                              showSign: true,
                            })}
                          </span>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>

              <dl className="flex flex-col gap-1 border-t border-border pt-3 text-sm leading-5">
                <div className="flex justify-between gap-2 text-text-secondary">
                  <dt>Subtotal bruto</dt>
                  <dd className="amount">{formatMoney(sale.subtotal)}</dd>
                </div>
                {saleHasLineDiscount ? (
                  <div className="flex justify-between gap-2 text-text-secondary">
                    <dt>Descuento en líneas</dt>
                    <dd className="amount">
                      {formatMoney(`-${sale.lineDiscountTotal}`, {
                        showSign: true,
                      })}
                    </dd>
                  </div>
                ) : null}
                {saleHasTicketDiscount ? (
                  <div className="flex justify-between gap-2 text-text-secondary">
                    <dt>Descuento al ticket</dt>
                    <dd className="amount">
                      {formatMoney(`-${sale.ticketDiscountAmount}`, {
                        showSign: true,
                      })}
                    </dd>
                  </div>
                ) : null}
                {saleHasDiscount &&
                ((saleHasLineDiscount && saleHasTicketDiscount) ||
                  (!saleHasLineDiscount && !saleHasTicketDiscount)) ? (
                  <div className="flex justify-between gap-2 text-text-secondary">
                    <dt>
                      {saleHasLineDiscount && saleHasTicketDiscount
                        ? "Descuento total"
                        : "Descuento"}
                    </dt>
                    <dd className="amount">
                      {formatMoney(`-${sale.discountTotal}`, {
                        showSign: true,
                      })}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2 text-text-secondary">
                  <dt>Impuestos</dt>
                  <dd className="amount">{formatMoney(sale.taxTotal)}</dd>
                </div>
                <div className="flex justify-between gap-2 pt-1 text-base leading-6 font-bold text-foreground">
                  <dt>TOTAL</dt>
                  <dd className="amount">{formatMoney(sale.total)}</dd>
                </div>
              </dl>

              <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm leading-5">
                <span className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                  Pagos
                </span>
                {sale.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex items-baseline justify-between gap-2"
                  >
                    <span className="text-text-secondary">
                      {METHOD_LABELS[payment.method]}
                      {payment.reference ? ` · ${payment.reference}` : ""}
                    </span>
                    <span className="amount font-semibold text-foreground">
                      {formatMoney(payment.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="font-mono text-xs leading-4 text-text-muted">
              UUID de idempotencia: {sale.clientUuid}
            </p>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                size="xl"
                onClick={() => setReceiptOpen(true)}
                className="w-full sm:w-auto"
              >
                <Printer className="size-6" aria-hidden="true" />
                Imprimir ticket
              </Button>
              <Button
                type="button"
                variant="primary"
                size="xl"
                onClick={onStartNewSale}
                className="w-full sm:w-auto"
              >
                Nueva venta
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {receiptOpen ? (
          <SaleReceiptDialog
            open={receiptOpen}
            onOpenChange={setReceiptOpen}
            sale={sale}
            variantMap={variantMap}
            warehouseName={warehouseName}
          />
        ) : null}
      </>
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) {
          onOpenChange(nextOpen)
        }
      }}
      disablePointerDismissal={submitting || payments.length > 0 || submitError !== null}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <div className="flex flex-wrap items-baseline justify-between gap-4 pr-6">
            <div>
              <DialogTitle>Cobrar venta</DialogTitle>
              <DialogDescription className="font-mono">
                ID idempotencia: {clientUuid}
              </DialogDescription>
            </div>
            <div className="text-right">
              <span className="block text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                Total a cobrar
              </span>
              <span className="amount text-2xl leading-8 font-bold text-foreground">
                {formatMoney(total)}
              </span>
            </div>
          </div>
        </DialogHeader>

        <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-lg border border-border bg-surface-muted px-4 py-3 text-sm leading-5">
          <div className="flex items-baseline gap-2 text-text-secondary">
            <dt>Subtotal bruto:</dt>
            <dd className="amount font-semibold text-foreground">
              {formatMoney(totals.subtotal)}
            </dd>
          </div>
          {hasLineDiscounts ? (
            <div className="flex items-baseline gap-2 text-text-secondary">
              <dt>Desc. líneas:</dt>
              <dd className="amount font-semibold text-foreground">
                {formatMoney(`-${totals.lineDiscountTotal}`, { showSign: true })}
              </dd>
            </div>
          ) : null}
          {hasTicketDiscount ? (
            <div className="flex items-baseline gap-2 text-text-secondary">
              <dt>Desc. ticket:</dt>
              <dd className="amount font-semibold text-foreground">
                {formatMoney(`-${totals.ticketDiscountAmount}`, {
                  showSign: true,
                })}
              </dd>
            </div>
          ) : null}
          <div className="flex items-baseline gap-2 text-text-secondary">
            <dt>Impuestos:</dt>
            <dd className="amount font-semibold text-foreground">
              {formatMoney(totals.taxTotal)}
            </dd>
          </div>
          <div className="ml-auto flex items-baseline gap-2 text-foreground">
            <dt className="font-semibold">Total neto:</dt>
            <dd className="amount font-bold">{formatMoney(totals.total)}</dd>
          </div>
        </dl>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-4">
            <div
              role="radiogroup"
              aria-label="Método de pago"
              className="grid grid-cols-3 gap-2"
            >
              {PAYMENT_METHODS.map((item) => {
                const isSelected = method === item.id

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={submitting}
                    onClick={() => handleSelectMethod(item.id)}
                    className={cn(
                      "flex h-22 flex-col items-center justify-center gap-2 rounded-lg border px-2 text-sm leading-5 font-semibold transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      isSelected
                        ? "border-2 border-primary bg-primary-tint text-primary"
                        : "border-border-control bg-surface text-foreground hover:bg-surface-muted",
                    )}
                  >
                    {item.icon("size-6")}
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>

            {hasRemaining || payments.length === 0 ? (
              <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="checkout-payment-amount">
                    Importe a aplicar ({METHOD_LABELS[method]})
                  </Label>
                  <Input
                    id="checkout-payment-amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={draftAmount}
                    disabled={submitting}
                    onFocus={() => setActiveField("amount")}
                    onChange={(event) => {
                      setDraftAmount(event.target.value)
                      setDraftError(null)
                    }}
                    className={cn(
                      "amount text-xl leading-7 font-bold",
                      activeField === "amount" && "border-primary",
                    )}
                  />
                </div>

                {method === "cash" ? (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="checkout-cash-tendered">
                      Efectivo entregado (para calcular cambio)
                    </Label>
                    <Input
                      id="checkout-cash-tendered"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="Igual al importe"
                      value={draftTendered}
                      disabled={submitting}
                      onFocus={() => setActiveField("tendered")}
                      onChange={(event) => {
                        setDraftTendered(event.target.value)
                        setDraftError(null)
                      }}
                      className={cn(
                        "amount text-xl leading-7 font-bold",
                        activeField === "tendered" && "border-primary",
                      )}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="checkout-payment-ref">
                      Referencia (opcional)
                    </Label>
                    <Input
                      id="checkout-payment-ref"
                      type="text"
                      maxLength={120}
                      placeholder="Número de operación o terminal"
                      value={draftReference}
                      disabled={submitting}
                      onChange={(event) => {
                        setDraftReference(event.target.value)
                        setDraftError(null)
                      }}
                    />
                  </div>
                )}

                {draftError !== null ? (
                  <FieldError>{draftError}</FieldError>
                ) : null}

                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={submitting}
                  onClick={handleAddPayment}
                  className="w-full"
                >
                  <Plus className="size-5" aria-hidden="true" />
                  Agregar pago (pago mixto)
                </Button>
              </div>
            ) : null}

            {payments.length > 0 ? (
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-3">
                <span className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                  Pagos añadidos
                </span>
                <ul className="flex flex-col gap-2">
                  {payments.map((payment) => (
                    <li
                      key={payment.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2"
                    >
                      <div className="flex min-w-0 flex-col">
                        <span className="text-sm leading-5 font-semibold text-foreground">
                          {METHOD_LABELS[payment.method]}
                        </span>
                        {payment.tendered !== undefined ? (
                          <span className="text-xs leading-4 text-text-secondary tabular-nums">
                            Entregado: {formatMoney(payment.tendered)} · Cambio:{" "}
                            {formatMoney(
                              subtractDecimals(payment.tendered, payment.amount),
                            )}
                          </span>
                        ) : payment.reference ? (
                          <span className="truncate text-xs leading-4 text-text-secondary">
                            Ref.: {payment.reference}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="amount text-sm leading-5 font-bold text-foreground">
                          {formatMoney(payment.amount)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={submitting}
                          aria-label={`Quitar pago en ${METHOD_LABELS[payment.method]}`}
                          onClick={() => handleRemovePayment(payment.id)}
                        >
                          <Trash2
                            className="size-5 text-danger"
                            aria-hidden="true"
                          />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>

                <dl className="flex flex-col gap-1 border-t border-border pt-2 text-sm leading-5">
                  <div className="flex justify-between gap-2 text-text-secondary">
                    <dt>Pagado</dt>
                    <dd className="amount font-semibold text-foreground">
                      {formatMoney(paidTotal)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="font-semibold text-foreground">Pendiente</dt>
                    <dd
                      className={cn(
                        "amount font-bold",
                        compareDecimals(remaining, "0") === 0
                          ? "text-success"
                          : "text-warning",
                      )}
                    >
                      {formatMoney(remaining)}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <Label htmlFor="checkout-customer">Cliente (opcional)</Label>
              <Select
                id="checkout-customer"
                value={customerId}
                disabled={submitting || customersResource.status === "loading"}
                onChange={(event) => setCustomerId(event.target.value)}
              >
                <option value="">Público general</option>
                {customersResource.status === "ready"
                  ? customersResource.data.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name} ({customer.code}) · Disp.{" "}
                        {formatMoney(customer.availableCredit)}
                      </option>
                    ))
                  : null}
              </Select>
              {method === "credit" && customerId === "" ? (
                <p className="text-xs leading-4 text-warning">
                  Selecciona un cliente con crédito disponible para cobrar a
                  crédito.
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="checkout-notes">Notas de venta (opcional)</Label>
              <Textarea
                id="checkout-notes"
                placeholder="Observaciones del ticket"
                maxLength={500}
                value={notes}
                disabled={submitting}
                onChange={(event) => setNotes(event.target.value)}
                className="min-h-16"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {previewChange !== null ? (
              <div className="flex flex-col items-center gap-1 rounded-lg border border-success-border bg-success-tint p-6 text-center">
                {previewTendered !== null ? (
                  <span className="text-base leading-6 text-text-secondary tabular-nums">
                    Recibido: {formatMoney(previewTendered)}
                  </span>
                ) : null}
                <span className="text-sm leading-5 font-semibold text-success">
                  Cambio
                </span>
                <span className="text-[32px] leading-10 font-bold text-success tabular-nums">
                  {formatMoney(previewChange)}
                </span>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting}
                onClick={() => handleQuickAmount(hasRemaining ? remaining : total)}
                className="flex-1 px-3 text-sm"
              >
                Exacto
              </Button>
              {QUICK_CASH_AMOUNTS.map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={submitting}
                  onClick={() => handleQuickAmount(value)}
                  className="flex-1 px-3 text-sm tabular-nums"
                >
                  {formatMoney(value)}
                </Button>
              ))}
            </div>

            <NumericKeypad
              onKeyPress={handleKeypadPress}
              disabled={submitting}
              label="Teclado numérico de cobro"
            />
          </div>
        </div>

        {submitError !== null ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-tint p-3 text-sm leading-5 text-danger"
          >
            <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              {submitStatusCode === 403 ? (
                <span className="text-xs leading-4 font-semibold tracking-[0.04em] uppercase">
                  Permiso denegado (403)
                </span>
              ) : submitStatusCode === 400 ? (
                <span className="text-xs leading-4 font-semibold tracking-[0.04em] uppercase">
                  Validación rechazada por el servidor (400)
                </span>
              ) : null}
              <span className="font-semibold">{submitError}</span>
              <span className="text-xs leading-4">
                Se conserva el mismo UUID ({shortId(clientUuid)}) para que el
                reintento no duplique la venta.
              </span>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <DialogClose disabled={submitting}>Volver</DialogClose>
          <Button
            type="button"
            variant="success"
            size="xl"
            disabled={submitting}
            onClick={() => void handleConfirm()}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <CircleCheck className="size-6" aria-hidden="true" />
            )}
            {submitError !== null ? "Reintentar cobro" : "Confirmar cobro"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
