"use client"

import { AlertTriangle, Ban, Printer } from "lucide-react"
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
import { shortId } from "@/lib/api/inventory"
import type { PaymentMethod, SaleDto } from "@/lib/api/sales"
import { useBusinessSettings } from "@/components/pos/layout/settings-provider"
import { compareDecimals, sumDecimals } from "@/lib/decimal"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"

export interface ReceiptVariantInfo {
  productName: string
  variantName: string
  variantSku: string
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  credit: "Crédito",
}

/**
 * Vista previa y comprobante imprimible (80 mm térmico / hoja estándar) para
 * ventas recién cobradas en `/caja` y ventas consultadas en `/ventas`.
 */
export function SaleReceiptDialog({
  open,
  onOpenChange,
  sale,
  variantMap,
  warehouseName,
  customerName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sale: SaleDto
  variantMap: ReadonlyMap<string, ReceiptVariantInfo>
  warehouseName?: string
  customerName?: string
}) {
  const { settings } = useBusinessSettings()
  const isVoided = sale.status === "voided"
  const needsReview =
    sale.needsReview || sale.status === "pending_review"
  const hasLineDiscount = compareDecimals(sale.lineDiscountTotal, "0") > 0
  const hasTicketDiscount =
    compareDecimals(sale.ticketDiscountAmount, "0") > 0
  const hasTotalDiscount = compareDecimals(sale.discountTotal, "0") > 0

  const saleChangeTotal = sumDecimals(
    sale.payments
      .filter((item) => item.changeAmount !== null)
      .map((item) => item.changeAmount ?? "0.00"),
  )

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" className="gap-4">
        <DialogHeader className="pos-receipt-no-print">
          <DialogTitle className="flex items-center gap-2">
            <Printer className="size-5 text-primary" aria-hidden="true" />
            Comprobante de venta
          </DialogTitle>
          <DialogDescription>
            Vista previa para impresora térmica de 80 mm o papel estándar.
          </DialogDescription>
        </DialogHeader>

        <article
          aria-label={`Comprobante de venta ${shortId(sale.id)}`}
          className="pos-receipt-print-area mx-auto flex w-full max-w-[320px] flex-col gap-3 rounded-lg border border-border bg-surface p-4 text-sm leading-5 text-foreground"
        >
          {/* Cabecera del comercio */}
          <header className="flex flex-col items-center gap-1 border-b border-dashed border-border pb-3 text-center">
            <h2 className="text-base leading-6 font-bold text-foreground">
              {settings.businessName}
            </h2>
            {settings.taxId ? (
              <p className="font-mono text-xs leading-4 text-text-secondary">
                RUC/NIT: {settings.taxId}
              </p>
            ) : null}
            {settings.address ? (
              <p className="text-xs leading-4 text-text-secondary">
                {settings.address}
              </p>
            ) : null}
            {settings.phone ? (
              <p className="text-xs leading-4 text-text-secondary">
                Tel.: {settings.phone}
              </p>
            ) : null}
            {warehouseName ? (
              <p className="text-xs leading-4 text-text-secondary">
                {warehouseName}
              </p>
            ) : null}
            <p className="text-xs leading-4 text-text-secondary tabular-nums">
              {formatDateTime(sale.createdAt)}
            </p>
            <p className="font-mono text-xs leading-4 text-text-secondary">
              Folio: {shortId(sale.id)}
            </p>
            <p className="font-mono text-xs leading-4 text-text-muted">
              Ref.: {shortId(sale.clientUuid)}
            </p>
            {customerName ? (
              <p className="text-xs leading-4 font-medium text-foreground">
                Cliente: {customerName}
              </p>
            ) : null}
          </header>

          {/* Estado destacado (anulada o pendiente de revisión) */}
          {isVoided ? (
            <div className="flex items-center justify-center gap-2 rounded-md border-2 border-danger bg-danger-tint px-3 py-2 text-center text-sm font-bold tracking-[0.04em] text-danger uppercase">
              <Ban className="size-4 shrink-0" aria-hidden="true" />
              <span>VENTA ANULADA</span>
            </div>
          ) : needsReview ? (
            <div className="flex items-center justify-center gap-2 rounded-md border border-warning-border bg-warning-tint px-3 py-2 text-center text-xs font-semibold tracking-[0.04em] text-warning uppercase">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>Pendiente de revisión</span>
            </div>
          ) : (
            <div className="pos-receipt-no-print flex justify-center">
              <Badge variant="success">Completada</Badge>
            </div>
          )}

          {/* Líneas de la venta */}
          <section
            aria-label="Artículos"
            className="flex flex-col gap-2 border-b border-dashed border-border pb-3"
          >
            <div className="flex justify-between text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
              <span>Artículo</span>
              <span>Importe</span>
            </div>

            <ul className="flex flex-col gap-2">
              {sale.lines.map((line) => {
                const variant = variantMap.get(line.variantId)
                const lineHasDiscount =
                  compareDecimals(line.discountAmount, "0") > 0
                const lineHasTax = compareDecimals(line.taxRate, "0") > 0

                return (
                  <li key={line.id} className="flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {variant
                          ? `${variant.productName} · ${variant.variantName}`
                          : `Variante ${shortId(line.variantId)}`}
                      </span>
                      <span className="amount shrink-0 font-semibold text-foreground">
                        {formatMoney(line.lineTotal)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs leading-4 text-text-secondary">
                      <span className="tabular-nums">
                        {formatQuantity(line.quantity, 3)} ×{" "}
                        {formatMoney(line.unitPrice)}
                        {lineHasTax ? ` · Imp. ${line.taxRate}%` : ""}
                      </span>
                      <span className="font-mono">
                        {variant?.variantSku ?? shortId(line.variantId)}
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
          </section>

          {/* Totales */}
          <dl className="flex flex-col gap-1 border-b border-dashed border-border pb-3 text-sm leading-5">
            <div className="flex justify-between gap-2 text-text-secondary">
              <dt>Subtotal</dt>
              <dd className="amount">{formatMoney(sale.subtotal)}</dd>
            </div>
            {hasLineDiscount ? (
              <div className="flex justify-between gap-2 text-text-secondary">
                <dt>Desc. líneas</dt>
                <dd className="amount">
                  {formatMoney(`-${sale.lineDiscountTotal}`, {
                    showSign: true,
                  })}
                </dd>
              </div>
            ) : null}
            {hasTicketDiscount ? (
              <div className="flex justify-between gap-2 text-text-secondary">
                <dt>Desc. ticket</dt>
                <dd className="amount">
                  {formatMoney(`-${sale.ticketDiscountAmount}`, {
                    showSign: true,
                  })}
                </dd>
              </div>
            ) : null}
            {hasTotalDiscount &&
            ((hasLineDiscount && hasTicketDiscount) ||
              (!hasLineDiscount && !hasTicketDiscount)) ? (
              <div className="flex justify-between gap-2 text-text-secondary">
                <dt>Descuento total</dt>
                <dd className="amount">
                  {formatMoney(`-${sale.discountTotal}`, { showSign: true })}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-2 text-text-secondary">
              <dt>Impuestos</dt>
              <dd className="amount">{formatMoney(sale.taxTotal)}</dd>
            </div>
            <div className="mt-1 flex justify-between gap-2 border-t border-border pt-2 text-lg leading-7 font-bold text-foreground">
              <dt>TOTAL</dt>
              <dd className="amount">{formatMoney(sale.total)}</dd>
            </div>
          </dl>

          {/* Desglose de pagos */}
          <section
            aria-label="Pagos"
            className="flex flex-col gap-2 border-b border-dashed border-border pb-3 text-xs leading-4"
          >
            <span className="font-semibold tracking-[0.04em] text-text-secondary uppercase">
              Pagos
            </span>
            {sale.payments.map((payment) => {
              const hasTendered = payment.tendered !== null
              const hasChange =
                payment.changeAmount !== null &&
                compareDecimals(payment.changeAmount, "0") > 0

              return (
                <div key={payment.id} className="flex flex-col gap-1">
                  <div className="flex justify-between gap-2 text-sm leading-5">
                    <span className="text-foreground">
                      {PAYMENT_METHOD_LABELS[payment.method]}
                      {payment.reference ? ` (${payment.reference})` : ""}
                    </span>
                    <span className="amount font-semibold text-foreground">
                      {formatMoney(payment.amount)}
                    </span>
                  </div>
                  {hasTendered && payment.tendered !== null ? (
                    <div className="flex justify-between gap-2 text-text-secondary">
                      <span>Recibido</span>
                      <span className="amount">
                        {formatMoney(payment.tendered)}
                      </span>
                    </div>
                  ) : null}
                  {hasChange && payment.changeAmount !== null ? (
                    <div className="flex justify-between gap-2 font-semibold text-foreground">
                      <span>Cambio</span>
                      <span className="amount">
                        {formatMoney(payment.changeAmount)}
                      </span>
                    </div>
                  ) : null}
                </div>
              )
            })}
            {sale.payments.length > 1 &&
            compareDecimals(saleChangeTotal, "0") > 0 ? (
              <div className="mt-1 flex justify-between gap-2 border-t border-border pt-1 text-sm leading-5 font-bold text-foreground">
                <span>Cambio total</span>
                <span className="amount">{formatMoney(saleChangeTotal)}</span>
              </div>
            ) : null}
          </section>

          {/* Notas */}
          {sale.notes !== null && sale.notes !== "" ? (
            <section
              aria-label="Notas"
              className="flex flex-col gap-1 border-b border-dashed border-border pb-3 text-xs leading-4"
            >
              <span className="font-semibold tracking-[0.04em] text-text-secondary uppercase">
                Notas
              </span>
              <p className="whitespace-pre-line text-foreground">{sale.notes}</p>
            </section>
          ) : null}

          <footer className="flex flex-col items-center gap-1 pt-1 text-center text-xs leading-4 text-text-secondary">
            <p className="font-semibold text-foreground">
              {isVoided
                ? "Comprobante de venta anulada"
                : settings.receiptFooter}
            </p>
            <p className="font-mono text-text-muted">ID: {sale.id}</p>
          </footer>
        </article>

        <DialogFooter className="pos-receipt-no-print">
          <DialogClose>Cerrar</DialogClose>
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={handlePrint}
          >
            <Printer className="size-5" aria-hidden="true" />
            Imprimir ticket
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
