"use client"

import { useState } from "react"
import { Clock, Minus, Percent, Plus, ShoppingCart, Trash2, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { shortId } from "@/lib/api/inventory"
import {
  compareDecimals,
  computeSaleLineAmounts,
  computeSaleTotals,
  decrementQuantityString,
  formatPercentString,
  incrementQuantityString,
  subtractDecimals,
  sumDecimals,
  validateQuantity,
} from "@/lib/decimal"
import { formatMoney, formatQuantity } from "@/lib/format"
import { cn } from "@/lib/utils"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { FieldError } from "@/components/pos/shared/field-error"
import {
  EMPTY_DISCOUNT_DRAFT,
  resolveLineDiscount,
  resolveTicketDiscount,
  type CartLine,
  type DiscountDraft,
  type DiscountInputMode,
} from "./pos-sale-types"

/**
 * Panel lateral derecho de ticket (`DESIGN.md`, sección 7): 360–420 px,
 * stepper de cantidad y controles de descuento con mínimo de 44×44 px,
 * importes tabulares y bloque fijo de totales con botón `Cobrar` `xl` `success`.
 */
export function PosTicketPanel({
  lines,
  clientUuid,
  canCheckout,
  balanceMap,
  balancesReady,
  maxDiscountPercent,
  isDiscountPolicyFallback,
  ticketDiscount,
  onChangeQuantity,
  onChangeLineDiscount,
  onChangeTicketDiscount,
  onRemoveLine,
  onClearCart,
  onHoldSale,
  onOpenHeldSales,
  heldSalesCount,
  onOpenCheckout,
}: {
  lines: readonly CartLine[]
  clientUuid: string | null
  canCheckout: boolean
  balanceMap: ReadonlyMap<string, string>
  balancesReady: boolean
  maxDiscountPercent: string
  isDiscountPolicyFallback: boolean
  ticketDiscount: DiscountDraft
  onChangeQuantity: (variantId: string, nextQuantity: string) => void
  onChangeLineDiscount: (variantId: string, nextDraft: DiscountDraft) => void
  onChangeTicketDiscount: (nextDraft: DiscountDraft) => void
  onRemoveLine: (variantId: string) => void
  onClearCart: () => void
  onHoldSale: (totalPreview: string) => void
  onOpenHeldSales: () => void
  heldSalesCount: number
  onOpenCheckout: () => void
}) {
  const [expandedDiscountLines, setExpandedDiscountLines] = useState<
    Record<string, boolean>
  >({})
  const [ticketDiscountOpen, setTicketDiscountOpen] = useState(false)

  const maxPercentLabel = formatPercentString(maxDiscountPercent)
  const hasInvalidQuantity = lines.some(
    (line) => validateQuantity(line.quantity) !== null,
  )

  const resolvedLines = lines.map((line) => {
    const quantityError = validateQuantity(line.quantity)
    const grossComputed =
      quantityError === null
        ? computeSaleLineAmounts({
            quantity: line.quantity,
            unitPrice: line.entry.price,
            discountAmount: "0.00",
            taxRate: line.entry.taxRate,
          })
        : null
    const discount =
      grossComputed !== null
        ? resolveLineDiscount(
            line.discountDraft,
            grossComputed.gross,
            maxDiscountPercent,
          )
        : {
            amount: "0.00",
            error: null,
            exceedsBase: false,
            exceedsLimit: false,
          }
    const computed =
      grossComputed !== null
        ? computeSaleLineAmounts({
            quantity: line.quantity,
            unitPrice: line.entry.price,
            discountAmount: discount.amount,
            taxRate: line.entry.taxRate,
          })
        : null

    return { line, quantityError, grossComputed, discount, computed }
  })

  const grossSubtotal = hasInvalidQuantity
    ? "0.00"
    : sumDecimals(
        resolvedLines.map((item) => item.grossComputed?.gross ?? "0.00"),
      )
  const lineDiscountSum = hasInvalidQuantity
    ? "0.00"
    : sumDecimals(resolvedLines.map((item) => item.discount.amount))
  const netSubtotal =
    compareDecimals(lineDiscountSum, grossSubtotal) >= 0
      ? "0.00"
      : subtractDecimals(grossSubtotal, lineDiscountSum)

  const ticketDiscountResolved =
    hasInvalidQuantity || lines.length === 0
      ? {
          amount: "0.00",
          error: null,
          exceedsBase: false,
          exceedsLimit: false,
        }
      : resolveTicketDiscount(
          ticketDiscount,
          grossSubtotal,
          lineDiscountSum,
          netSubtotal,
          maxDiscountPercent,
        )

  const hasLineDiscountError = resolvedLines.some(
    (item) => item.discount.error !== null,
  )
  const hasTicketDiscountError = ticketDiscountResolved.error !== null

  const totals = computeSaleTotals(
    hasInvalidQuantity
      ? []
      : resolvedLines.map((item) => ({
          quantity: item.line.quantity,
          unitPrice: item.line.entry.price,
          discountAmount: item.discount.amount,
          taxRate: item.line.entry.taxRate,
        })),
    ticketDiscountResolved.amount,
  )

  const hasLineDiscounts = compareDecimals(totals.lineDiscountTotal, "0") > 0
  const hasTicketDiscount =
    compareDecimals(totals.ticketDiscountAmount, "0") > 0
  const totalInvalid = lines.length === 0 || hasInvalidQuantity
  const canSubmit =
    canCheckout &&
    !totalInvalid &&
    !hasLineDiscountError &&
    !hasTicketDiscountError &&
    !totals.ticketDiscountExceedsNet &&
    compareDecimals(totals.total, "0") >= 0

  const showTicketDiscountPanel =
    lines.length > 0 &&
    (ticketDiscountOpen ||
      ticketDiscount.value.trim() !== "" ||
      hasTicketDiscountError)

  function toggleLineDiscount(variantId: string) {
    setExpandedDiscountLines((current) => ({
      ...current,
      [variantId]: !current[variantId],
    }))
  }

  function handleLineModeChange(
    line: CartLine,
    nextMode: DiscountInputMode,
  ) {
    if (line.discountDraft.mode === nextMode) {
      return
    }
    onChangeLineDiscount(line.entry.variantId, {
      mode: nextMode,
      value: "",
    })
  }

  function handleTicketModeChange(nextMode: DiscountInputMode) {
    if (ticketDiscount.mode === nextMode) {
      return
    }
    onChangeTicketDiscount({
      mode: nextMode,
      value: "",
    })
  }

  return (
    <aside
      aria-label="Ticket de venta"
      className="flex w-full shrink-0 flex-col rounded-lg border border-border bg-surface shadow-sm lg:w-[404px]"
    >
      <div className="flex h-12 items-center justify-between gap-2 border-b border-border px-4">
        <span className="text-base leading-6 font-semibold text-foreground">
          Ticket actual
        </span>
        <div className="flex items-center gap-2">
          <Badge variant="neutral" className="tabular-nums">
            <Percent aria-hidden="true" />
            Máx. {maxPercentLabel}
          </Badge>
          {clientUuid !== null ? (
            <Badge variant="neutral" className="font-mono">
              ID {shortId(clientUuid)}
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-60 flex-1 flex-col overflow-y-auto p-3">
        {lines.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              icon={ShoppingCart}
              title="Ticket vacío"
              description="Escanea un producto para comenzar."
            />
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {resolvedLines.map(
              ({ line, quantityError, discount, computed }) => {
                const available = balancesReady
                  ? (balanceMap.get(line.entry.variantId) ?? "0.000")
                  : null
                const exceedsStock =
                  available !== null &&
                  quantityError === null &&
                  compareDecimals(line.quantity, available) > 0
                const incrementDisabled =
                  available !== null &&
                  quantityError === null &&
                  compareDecimals(line.quantity, available) >= 0

                const hasActiveDiscount =
                  compareDecimals(discount.amount, "0") > 0
                const hasError =
                  quantityError !== null ||
                  exceedsStock ||
                  discount.error !== null
                const isDiscountExpanded =
                  Boolean(expandedDiscountLines[line.entry.variantId]) ||
                  discount.error !== null

                return (
                  <li
                    key={line.entry.variantId}
                    className={cn(
                      "flex flex-col gap-2 rounded-lg border p-3",
                      hasError
                        ? "border-danger-border bg-danger-tint"
                        : "border-border bg-surface",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-sm leading-5 font-semibold text-foreground">
                          {line.entry.productName}
                        </span>
                        <span className="truncate text-xs leading-4 text-text-secondary">
                          {line.entry.variantName} ·{" "}
                          <span className="font-mono">
                            {line.entry.variantSku}
                          </span>
                        </span>
                        <span className="text-xs leading-4 text-text-muted tabular-nums">
                          {formatMoney(line.entry.price)} / {line.entry.unit}
                          {compareDecimals(line.entry.taxRate, "0") > 0
                            ? ` · Imp. ${line.entry.taxRate}%`
                            : ""}
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Quitar ${line.entry.productName}`}
                        onClick={() => onRemoveLine(line.entry.variantId)}
                      >
                        <Trash2
                          className="size-5 text-danger"
                          aria-hidden="true"
                        />
                      </Button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label={`Disminuir cantidad de ${line.entry.productName}`}
                          onClick={() => {
                            if (quantityError !== null) {
                              onChangeQuantity(line.entry.variantId, "1")
                              return
                            }
                            const next = decrementQuantityString(line.quantity)
                            if (compareDecimals(next, "0") <= 0) {
                              onRemoveLine(line.entry.variantId)
                              return
                            }
                            onChangeQuantity(line.entry.variantId, next)
                          }}
                        >
                          <Minus className="size-5" aria-hidden="true" />
                        </Button>
                        <Input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Cantidad de ${line.entry.productName}`}
                          aria-invalid={
                            quantityError !== null || exceedsStock || undefined
                          }
                          value={line.quantity}
                          onChange={(event) =>
                            onChangeQuantity(
                              line.entry.variantId,
                              event.target.value,
                            )
                          }
                          className="h-11 w-20 px-2 text-center text-sm font-semibold tabular-nums"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          disabled={incrementDisabled}
                          aria-label={`Aumentar cantidad de ${line.entry.productName}`}
                          onClick={() => {
                            const base =
                              quantityError !== null ? "0" : line.quantity
                            onChangeQuantity(
                              line.entry.variantId,
                              incrementQuantityString(base),
                            )
                          }}
                        >
                          <Plus className="size-5" aria-hidden="true" />
                        </Button>
                      </div>

                      <span className="amount text-base leading-6 font-bold text-foreground">
                        {computed !== null
                          ? formatMoney(computed.lineTotal)
                          : "—"}
                      </span>
                    </div>

                    {/* Descuento por línea */}
                    {isDiscountExpanded ? (
                      <div className="flex flex-col gap-2 border-t border-border pt-2">
                        <div className="flex items-center gap-2">
                          <div
                            role="group"
                            aria-label={`Tipo de descuento de ${line.entry.productName}`}
                            className="inline-flex shrink-0 rounded-md bg-surface-muted p-1"
                          >
                            <button
                              type="button"
                              aria-pressed={
                                line.discountDraft.mode === "amount"
                              }
                              onClick={() =>
                                handleLineModeChange(line, "amount")
                              }
                              className={cn(
                                "h-11 min-w-11 rounded-md px-2 text-xs font-semibold transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                line.discountDraft.mode === "amount"
                                  ? "bg-surface text-foreground shadow-sm"
                                  : "text-text-secondary hover:text-foreground",
                              )}
                            >
                              C$
                            </button>
                            <button
                              type="button"
                              aria-pressed={
                                line.discountDraft.mode === "percent"
                              }
                              onClick={() =>
                                handleLineModeChange(line, "percent")
                              }
                              className={cn(
                                "h-11 min-w-11 rounded-md px-2 text-xs font-semibold transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                line.discountDraft.mode === "percent"
                                  ? "bg-surface text-foreground shadow-sm"
                                  : "text-text-secondary hover:text-foreground",
                              )}
                            >
                              %
                            </button>
                          </div>

                          <Input
                            type="text"
                            inputMode="decimal"
                            placeholder={
                              line.discountDraft.mode === "percent"
                                ? "0.00 %"
                                : "0.00"
                            }
                            aria-label={`Descuento en ${
                              line.discountDraft.mode === "percent"
                                ? "porcentaje"
                                : "córdobas"
                            } para ${line.entry.productName}`}
                            aria-invalid={discount.error !== null || undefined}
                            value={line.discountDraft.value}
                            onChange={(event) =>
                              onChangeLineDiscount(line.entry.variantId, {
                                mode: line.discountDraft.mode,
                                value: event.target.value,
                              })
                            }
                            className="amount h-11 min-w-0 flex-1 text-sm font-semibold tabular-nums"
                          />

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={
                              line.discountDraft.value.trim() !== ""
                                ? `Quitar descuento de ${line.entry.productName}`
                                : `Cerrar descuento de ${line.entry.productName}`
                            }
                            onClick={() => {
                              onChangeLineDiscount(
                                line.entry.variantId,
                                EMPTY_DISCOUNT_DRAFT,
                              )
                              setExpandedDiscountLines((current) => ({
                                ...current,
                                [line.entry.variantId]: false,
                              }))
                            }}
                          >
                            <X className="size-5" aria-hidden="true" />
                          </Button>
                        </div>

                        {discount.error === null ? (
                          <div className="flex items-center justify-between gap-2 text-xs leading-4 text-text-secondary tabular-nums">
                            <span>Máx. {maxPercentLabel}</span>
                            {hasActiveDiscount ? (
                              <span>
                                Aplicado:{" "}
                                {formatMoney(`-${discount.amount}`, {
                                  showSign: true,
                                })}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="lg"
                          onClick={() =>
                            toggleLineDiscount(line.entry.variantId)
                          }
                          className="h-11 px-2 text-xs leading-4 font-semibold"
                        >
                          <Percent className="size-4" aria-hidden="true" />
                          {hasActiveDiscount
                            ? line.discountDraft.mode === "percent"
                              ? `Desc. ${formatPercentString(line.discountDraft.value)} (${formatMoney(`-${discount.amount}`, { showSign: true })})`
                              : `Desc. ${formatMoney(`-${discount.amount}`, { showSign: true })}`
                            : "Descuento de línea"}
                        </Button>
                      </div>
                    )}

                    {quantityError !== null ? (
                      <FieldError>{quantityError}</FieldError>
                    ) : exceedsStock && available !== null ? (
                      <p
                        role="alert"
                        className="text-xs leading-4 text-danger tabular-nums"
                      >
                        Stock disponible: {formatQuantity(available, 3)}.
                      </p>
                    ) : null}

                    {discount.error !== null ? (
                      <FieldError>{discount.error}</FieldError>
                    ) : null}
                  </li>
                )
              },
            )}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-border p-4">
        {lines.length > 0 ? (
          showTicketDiscountPanel ? (
            <div
              className={cn(
                "flex flex-col gap-2 rounded-lg border p-3",
                hasTicketDiscountError
                  ? "border-danger-border bg-danger-tint"
                  : "border-border bg-surface-muted",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                  Descuento al ticket
                </span>
                <span className="text-xs leading-4 text-text-secondary tabular-nums">
                  Máx. {maxPercentLabel}
                  {isDiscountPolicyFallback ? " (local)" : ""}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label="Tipo de descuento al ticket"
                  className="inline-flex shrink-0 rounded-md bg-surface p-1"
                >
                  <button
                    type="button"
                    aria-pressed={ticketDiscount.mode === "amount"}
                    onClick={() => handleTicketModeChange("amount")}
                    className={cn(
                      "h-11 min-w-11 rounded-md px-2 text-xs font-semibold transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      ticketDiscount.mode === "amount"
                        ? "bg-primary-tint text-primary"
                        : "text-text-secondary hover:text-foreground",
                    )}
                  >
                    C$
                  </button>
                  <button
                    type="button"
                    aria-pressed={ticketDiscount.mode === "percent"}
                    onClick={() => handleTicketModeChange("percent")}
                    className={cn(
                      "h-11 min-w-11 rounded-md px-2 text-xs font-semibold transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      ticketDiscount.mode === "percent"
                        ? "bg-primary-tint text-primary"
                        : "text-text-secondary hover:text-foreground",
                    )}
                  >
                    %
                  </button>
                </div>

                <Input
                  id="ticket-discount-input"
                  type="text"
                  inputMode="decimal"
                  placeholder={
                    ticketDiscount.mode === "percent" ? "0.00 %" : "0.00"
                  }
                  aria-label={`Descuento global al ticket en ${
                    ticketDiscount.mode === "percent"
                      ? "porcentaje"
                      : "córdobas"
                  }`}
                  aria-invalid={hasTicketDiscountError || undefined}
                  value={ticketDiscount.value}
                  onChange={(event) =>
                    onChangeTicketDiscount({
                      mode: ticketDiscount.mode,
                      value: event.target.value,
                    })
                  }
                  className="amount h-11 min-w-0 flex-1 bg-surface text-sm font-semibold tabular-nums"
                />

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={
                    ticketDiscount.value.trim() !== ""
                      ? "Quitar descuento del ticket"
                      : "Cerrar descuento del ticket"
                  }
                  onClick={() => {
                    onChangeTicketDiscount(EMPTY_DISCOUNT_DRAFT)
                    setTicketDiscountOpen(false)
                  }}
                >
                  <X className="size-5" aria-hidden="true" />
                </Button>
              </div>

              {ticketDiscountResolved.error !== null ? (
                <FieldError>{ticketDiscountResolved.error}</FieldError>
              ) : ticketDiscount.mode === "percent" &&
                ticketDiscount.value.trim() !== "" &&
                compareDecimals(ticketDiscountResolved.amount, "0") > 0 ? (
                <p className="text-xs leading-4 text-text-secondary tabular-nums">
                  Equivale a{" "}
                  {formatMoney(`-${ticketDiscountResolved.amount}`, {
                    showSign: true,
                  })}{" "}
                  sobre subtotal neto ({formatMoney(netSubtotal)}).
                </p>
              ) : null}
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setTicketDiscountOpen(true)}
              className="w-full justify-between"
            >
              <span className="inline-flex items-center gap-2">
                <Percent className="size-5" aria-hidden="true" />
                Descuento al ticket
              </span>
              <span className="text-xs leading-4 font-semibold text-text-secondary tabular-nums">
                Máx. {maxPercentLabel}
              </span>
            </Button>
          )
        ) : null}

        <dl className="flex flex-col gap-2 text-sm leading-5">
          <div className="flex items-baseline justify-between gap-2 text-text-secondary">
            <dt>Subtotal bruto</dt>
            <dd className="amount">
              {totalInvalid ? "—" : formatMoney(totals.subtotal)}
            </dd>
          </div>
          {hasLineDiscounts ? (
            <div className="flex items-baseline justify-between gap-2 text-text-secondary">
              <dt>Descuento en líneas</dt>
              <dd className="amount">
                {formatMoney(`-${totals.lineDiscountTotal}`, {
                  showSign: true,
                })}
              </dd>
            </div>
          ) : null}
          {hasTicketDiscount ? (
            <div className="flex items-baseline justify-between gap-2 text-text-secondary">
              <dt>Descuento al ticket</dt>
              <dd className="amount">
                {formatMoney(`-${totals.ticketDiscountAmount}`, {
                  showSign: true,
                })}
              </dd>
            </div>
          ) : null}
          {hasLineDiscounts && hasTicketDiscount ? (
            <div className="flex items-baseline justify-between gap-2 font-semibold text-text-secondary">
              <dt>Descuento total</dt>
              <dd className="amount">
                {formatMoney(`-${totals.discountTotal}`, { showSign: true })}
              </dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-2 text-text-secondary">
            <dt>Impuestos</dt>
            <dd className="amount">
              {totalInvalid ? "—" : formatMoney(totals.taxTotal)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2 border-t border-border pt-2">
            <dt className="text-base leading-6 font-semibold text-foreground">
              TOTAL
            </dt>
            <dd className="amount text-2xl leading-8 font-bold text-foreground">
              {totalInvalid ? "—" : formatMoney(totals.total)}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={lines.length === 0}
              onClick={() => onHoldSale(totalInvalid ? "0.00" : totals.total)}
            >
              <Clock className="size-5" aria-hidden="true" />
              Espera
            </Button>
            {heldSalesCount > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={onOpenHeldSales}
              >
                En espera ({heldSalesCount})
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                disabled={lines.length === 0}
                onClick={onClearCart}
              >
                <Trash2 className="size-5" aria-hidden="true" />
                Vaciar
              </Button>
            )}
          </div>
          {heldSalesCount > 0 && lines.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              onClick={onClearCart}
              className="w-full"
            >
              <Trash2 className="size-5" aria-hidden="true" />
              Vaciar carrito
            </Button>
          ) : null}
          <Button
            type="button"
            variant="success"
            size="xl"
            disabled={!canSubmit}
            onClick={onOpenCheckout}
            className="w-full"
          >
            Cobrar{" "}
            {!totalInvalid ? (
              <span className="tabular-nums">{formatMoney(totals.total)}</span>
            ) : null}
          </Button>
        </div>
      </div>
    </aside>
  )
}
